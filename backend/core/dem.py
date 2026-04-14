"""
DEM (Digital Elevation Model) Manager
Primary source: AWS terrain tiles (elevation-tiles-prod) — public S3, no auth required.
  URL: https://s3.amazonaws.com/elevation-tiles-prod/skadi/{NS}{lat}/{NS}{lat}{EW}{lon}.hgt.gz
  Format: SRTM1 HGT — 3601×3601 int16 big-endian, ~30m resolution.
Fallback: OpenTopoData API (batch up to 100 points, free, no key).
No rasterio required — HGT parsed directly with NumPy.
"""

import os
import gzip
import json
import math
import logging
import urllib.request
from pathlib import Path
from collections import OrderedDict

import numpy as np

logger = logging.getLogger(__name__)

CACHE_DIR = os.environ.get("SRTM_CACHE_DIR", "data/srtm_cache")
MAX_TILES_IN_RAM = int(os.environ.get("MAX_DEM_TILES_IN_RAM", "6"))

# SRTM1 HGT tiles on public AWS S3 (Mapzen / Tilezen)
_AWS_URL = (
    "https://s3.amazonaws.com/elevation-tiles-prod/skadi"
    "/{ns}{lat:02d}/{ns}{lat:02d}{ew}{lon:03d}.hgt.gz"
)

# OpenTopoData SRTM-30m (up to 100 pts per request, 1 req/s rate limit)
_OPENTOPO_URL = "https://api.opentopodata.org/v1/srtm30m?locations={locs}"

# HGT SRTM1 grid size
_HGT_SIZE = 3601


class TileNotFoundError(Exception):
    pass


class DEMTile:
    """One 1°×1° SRTM1 tile (3601×3601 int16 array)."""

    def __init__(self, lat_floor: int, lon_floor: int, data: np.ndarray):
        # data shape: (3601, 3601), row 0 = north edge, col 0 = west edge
        self.lat_floor = lat_floor
        self.lon_floor = lon_floor
        self.data = data.astype(np.float32)
        # Replace no-data sentinel
        self.data[self.data == -32768] = 0.0
        self.size = self.data.shape[0]  # 3601

    def get_elevation(self, lat: float, lon: float) -> float:
        """Bilinear interpolation."""
        # row 0 = north (lat_floor+1), row size-1 = south (lat_floor)
        row_f = (self.lat_floor + 1 - lat) * (self.size - 1)
        col_f = (lon - self.lon_floor) * (self.size - 1)

        r0 = int(math.floor(row_f))
        c0 = int(math.floor(col_f))
        r1 = min(r0 + 1, self.size - 1)
        c1 = min(c0 + 1, self.size - 1)
        r0 = max(r0, 0)
        c0 = max(c0, 0)

        dr = row_f - r0
        dc = col_f - c0

        v = (
            self.data[r0, c0] * (1 - dr) * (1 - dc)
            + self.data[r0, c1] * (1 - dr) * dc
            + self.data[r1, c0] * dr * (1 - dc)
            + self.data[r1, c1] * dr * dc
        )
        return float(v)


class DEMManager:
    """
    Manages SRTM1 HGT tiles.
    Downloads from AWS S3 on first access, caches on disk and in RAM (LRU).
    Falls back to OpenTopoData API if the tile cannot be downloaded.
    """

    def __init__(self, cache_dir: str = CACHE_DIR, max_tiles: int = MAX_TILES_IN_RAM):
        self.cache_dir = Path(cache_dir)
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.max_tiles = max_tiles
        self._tile_cache: OrderedDict[str, DEMTile] = OrderedDict()
        self._failed_tiles: set[str] = set()  # avoid repeated failed downloads

    # ── Tile key / path ───────────────────────────────────────────────────

    def _tile_key(self, lat_floor: int, lon_floor: int) -> str:
        ns = "N" if lat_floor >= 0 else "S"
        ew = "E" if lon_floor >= 0 else "W"
        return f"{ns}{abs(lat_floor):02d}{ew}{abs(lon_floor):03d}"

    def _hgt_path(self, key: str) -> Path:
        return self.cache_dir / f"{key}.hgt"

    # ── Download ──────────────────────────────────────────────────────────

    def _download_tile(self, lat_floor: int, lon_floor: int) -> Path | None:
        key = self._tile_key(lat_floor, lon_floor)
        path = self._hgt_path(key)

        if path.exists() and path.stat().st_size > 1000:
            return path

        if key in self._failed_tiles:
            return None

        ns = "N" if lat_floor >= 0 else "S"
        ew = "E" if lon_floor >= 0 else "W"
        url = _AWS_URL.format(
            ns=ns, lat=abs(lat_floor), ew=ew, lon=abs(lon_floor)
        )
        gz_path = path.with_suffix(".hgt.gz")

        logger.info(f"Downloading DEM tile {key} from AWS S3…")
        try:
            req = urllib.request.Request(
                url, headers={"User-Agent": "rf-reception-planner/1.0"}
            )
            with urllib.request.urlopen(req, timeout=30) as resp:
                gz_data = resp.read()

            # Decompress
            raw = gzip.decompress(gz_data)
            expected = _HGT_SIZE * _HGT_SIZE * 2  # int16
            if len(raw) < expected:
                raise ValueError(f"HGT file too small: {len(raw)} bytes (expected {expected})")

            path.write_bytes(raw[:expected])
            logger.info(f"Tile {key} saved ({path.stat().st_size // 1024} KB)")
            return path

        except Exception as e:
            logger.warning(f"Failed to download tile {key}: {e}")
            self._failed_tiles.add(key)
            if path.exists():
                path.unlink()
            return None

    # ── Load ──────────────────────────────────────────────────────────────

    def _load_tile(self, lat_floor: int, lon_floor: int) -> DEMTile | None:
        key = self._tile_key(lat_floor, lon_floor)

        if key in self._tile_cache:
            self._tile_cache.move_to_end(key)
            return self._tile_cache[key]

        path = self._download_tile(lat_floor, lon_floor)
        if path is None:
            return None

        raw = np.frombuffer(path.read_bytes(), dtype=">i2")  # big-endian int16
        data = raw.reshape(_HGT_SIZE, _HGT_SIZE)
        tile = DEMTile(lat_floor, lon_floor, data)

        self._tile_cache[key] = tile
        if len(self._tile_cache) > self.max_tiles:
            evicted, _ = self._tile_cache.popitem(last=False)
            logger.debug(f"Evicted tile {evicted} from RAM cache")

        return tile

    # ── OpenTopoData fallback (batch) ─────────────────────────────────────

    def _fallback_batch(self, points: list[tuple[float, float]]) -> list[float]:
        """Query OpenTopoData for up to 100 points at once."""
        results = [0.0] * len(points)
        # chunk into 100-point batches
        for i in range(0, len(points), 100):
            chunk = points[i : i + 100]
            locs = "|".join(f"{lat},{lon}" for lat, lon in chunk)
            url = _OPENTOPO_URL.format(locs=locs)
            try:
                req = urllib.request.Request(
                    url, headers={"User-Agent": "rf-reception-planner/1.0"}
                )
                with urllib.request.urlopen(req, timeout=10) as resp:
                    data = json.loads(resp.read())
                for j, res in enumerate(data.get("results", [])):
                    elev = res.get("elevation") or 0.0
                    results[i + j] = float(elev)
            except Exception as e:
                logger.warning(f"OpenTopoData batch failed: {e}")
        return results

    # ── Public API ────────────────────────────────────────────────────────

    def get_elevation(self, lat: float, lon: float) -> float:
        """Return elevation in metres for a geographic point."""
        lat_floor = int(math.floor(lat))
        lon_floor = int(math.floor(lon))
        tile = self._load_tile(lat_floor, lon_floor)
        if tile is not None:
            return tile.get_elevation(lat, lon)
        # fallback
        results = self._fallback_batch([(lat, lon)])
        return results[0]

    def get_elevation_profile(
        self,
        lat1: float, lon1: float,
        lat2: float, lon2: float,
        num_points: int = 200,
    ) -> list[dict]:
        """
        Elevation profile from (lat1, lon1) to (lat2, lon2).
        Returns [{"distance_m", "elevation_m", "lat", "lon"}, …]
        """
        total_dist = haversine_distance(lat1, lon1, lat2, lon2)
        brng = bearing(lat1, lon1, lat2, lon2)

        coords: list[tuple[float, float]] = []
        for i in range(num_points):
            frac = i / max(num_points - 1, 1)
            dist = frac * total_dist
            lat, lon = destination_point(lat1, lon1, brng, dist)
            coords.append((lat, lon))

        elevations = self.get_elevations_batch(coords)

        points = []
        for i, ((lat, lon), elev) in enumerate(zip(coords, elevations)):
            dist = i / max(num_points - 1, 1) * total_dist
            points.append({
                "distance_m": round(dist, 1),
                "elevation_m": round(float(elev), 1),
                "lat": lat,
                "lon": lon,
            })
        return points

    def get_elevations_batch(self, points: list[tuple[float, float]]) -> np.ndarray:
        """Batch elevation lookup. Uses tile data where available, API fallback otherwise."""
        result = np.zeros(len(points), dtype=np.float32)
        fallback_indices: list[int] = []
        fallback_coords: list[tuple[float, float]] = []

        for i, (lat, lon) in enumerate(points):
            lat_floor = int(math.floor(lat))
            lon_floor = int(math.floor(lon))
            tile = self._load_tile(lat_floor, lon_floor)
            if tile is not None:
                result[i] = tile.get_elevation(lat, lon)
            else:
                fallback_indices.append(i)
                fallback_coords.append((lat, lon))

        if fallback_coords:
            fb = self._fallback_batch(fallback_coords)
            for idx, elev in zip(fallback_indices, fb):
                result[idx] = elev

        return result


# ── Coordinate math ────────────────────────────────────────────────────────

def haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6_371_000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlam / 2) ** 2
    return 2 * R * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dlam = math.radians(lon2 - lon1)
    x = math.sin(dlam) * math.cos(phi2)
    y = math.cos(phi1) * math.sin(phi2) - math.sin(phi1) * math.cos(phi2) * math.cos(dlam)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def destination_point(lat: float, lon: float, bearing_deg: float, distance_m: float) -> tuple[float, float]:
    R = 6_371_000.0
    d = distance_m / R
    brng = math.radians(bearing_deg)
    phi1 = math.radians(lat)
    lam1 = math.radians(lon)
    phi2 = math.asin(
        math.sin(phi1) * math.cos(d)
        + math.cos(phi1) * math.sin(d) * math.cos(brng)
    )
    lam2 = lam1 + math.atan2(
        math.sin(brng) * math.sin(d) * math.cos(phi1),
        math.cos(d) - math.sin(phi1) * math.sin(phi2),
    )
    return math.degrees(phi2), math.degrees(lam2)
