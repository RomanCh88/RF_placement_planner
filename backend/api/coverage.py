"""
POST /api/coverage — Coverage zone calculation endpoint
"""

import time
import math
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from core.dem import DEMManager, destination_point, bearing as geo_bearing, haversine_distance
from core.reception import calculate_received_power, angle_from_boresight, dbm_to_quality, SignalMode
from core.antenna import AntennaType
from core.propagation import fspl_db

router = APIRouter()
dem_manager = DEMManager()

# ── Request / Response models ──────────────────────────────────────────────

class AntennaParams(BaseModel):
    lat: float
    lon: float
    azimuth_deg: float = Field(ge=0, le=360)
    height_m: float = Field(default=3.0, ge=0)
    type: AntennaType = AntennaType.LOG_PERIODIC_100_500
    frequency_mhz: float = Field(default=300.0, ge=10, le=6000)
    tx_antenna_type: AntennaType | None = None


class CalculationParams(BaseModel):
    radius_km: float = Field(default=20.0, ge=1, le=100)
    resolution_deg: float = Field(default=2.0, ge=0.5, le=10)
    radial_step_m: float = Field(default=200.0, ge=50, le=1000)
    source_power_w: float = Field(default=5.0, ge=0.1, le=1000)
    source_height_m: float = Field(default=1.5, ge=0)


class CoverageRequest(BaseModel):
    antenna: AntennaParams
    calculation: CalculationParams = CalculationParams()
    signal_mode: str = "analog"


class CoveragePoint(BaseModel):
    distance_m: float
    lat: float
    lon: float
    received_power_dbm: float
    signal_quality: str
    los_status: str


class BearingSection(BaseModel):
    bearing_deg: float
    points: list[CoveragePoint]


class CoverageResponse(BaseModel):
    center: dict
    azimuth_deg: float
    coverage: list[BearingSection]
    calculation_time_ms: int
    dem_tiles_used: list[str]


# ── Endpoint ───────────────────────────────────────────────────────────────

@router.post("/coverage", response_model=CoverageResponse)
async def compute_coverage(req: CoverageRequest):
    t0 = time.time()
    ant = req.antenna
    calc = req.calculation

    num_radials = max(1, round(360.0 / calc.resolution_deg))
    max_steps = max(1, round(calc.radius_km * 1000 / calc.radial_step_m))

    coverage: list[BearingSection] = []
    tiles_used: set[str] = set()

    ant_elevation = dem_manager.get_elevation(ant.lat, ant.lon)
    mode = SignalMode(req.signal_mode) if req.signal_mode in SignalMode._value2member_map_ else SignalMode.ANALOG

    for i in range(num_radials):
        brng = (i * 360.0 / num_radials) % 360.0
        off_axis = angle_from_boresight(ant.azimuth_deg, brng)

        points: list[CoveragePoint] = []

        for step in range(1, max_steps + 1):
            dist_m = step * calc.radial_step_m
            dist_km = dist_m / 1000.0

            pt_lat, pt_lon = destination_point(ant.lat, ant.lon, brng, dist_m)
            pt_elevation = dem_manager.get_elevation(pt_lat, pt_lon)

            # Build simplified profile (just endpoints + midpoint for performance)
            profile_pts = 30
            # Profile from antenna (index 0, distance=0) to target (index -1, distance=D)
            # This is already the correct order for check_los (receiver=index 0)
            profile = dem_manager.get_elevation_profile(
                ant.lat, ant.lon, pt_lat, pt_lon, num_points=profile_pts
            )

            result = calculate_received_power(
                source_power_w=calc.source_power_w,
                distance_km=dist_km,
                frequency_mhz=ant.frequency_mhz,
                elevation_profile=profile,
                antenna_type=ant.type,
                angle_from_boresight=off_axis,
                rx_height_m=ant.height_m,
                tx_height_m=calc.source_height_m,
                signal_mode=mode,
                tx_antenna_type=ant.tx_antenna_type,
            )

            points.append(CoveragePoint(
                distance_m=round(dist_m, 0),
                lat=round(pt_lat, 6),
                lon=round(pt_lon, 6),
                received_power_dbm=result.received_power_dbm,
                signal_quality=result.signal_quality.value,
                los_status=result.los_status,
            ))

        coverage.append(BearingSection(bearing_deg=round(brng, 1), points=points))

    elapsed_ms = int((time.time() - t0) * 1000)

    return CoverageResponse(
        center={"lat": ant.lat, "lon": ant.lon},
        azimuth_deg=ant.azimuth_deg,
        coverage=coverage,
        calculation_time_ms=elapsed_ms,
        dem_tiles_used=list(tiles_used),
    )
