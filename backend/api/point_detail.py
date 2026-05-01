"""
POST /api/point-detail — Detailed reception analysis for a specific target point
"""

import math
from fastapi import APIRouter
from pydantic import BaseModel, Field

from core.dem import (
    DEMManager, haversine_distance, bearing as geo_bearing,
    destination_point
)
from core.reception import (
    calculate_received_power, angle_from_boresight,
    dbm_to_quality, watts_to_dbm, SignalMode
)
from core.propagation import check_los, fspl_db, fresnel_radius_m
from core.antenna import AntennaType, get_antenna_gain

router = APIRouter()
dem_manager = DEMManager()

SOURCE_POWERS_W = [1, 5, 10, 25, 50]

# ── Models ─────────────────────────────────────────────────────────────────

class AntennaParams(BaseModel):
    lat: float
    lon: float
    azimuth_deg: float
    height_m: float = 3.0
    type: AntennaType = AntennaType.LOG_PERIODIC_100_500
    tx_antenna_type: AntennaType | None = None


class TargetParams(BaseModel):
    lat: float
    lon: float


class PointDetailRequest(BaseModel):
    antenna: AntennaParams
    target: TargetParams
    frequencies_mhz: list[float] = Field(default=[150, 300, 450])
    signal_mode: str = "analog"


class ReceptionTableRow(BaseModel):
    source_power_w: float
    source_power_dbm: float
    received_dbm: float
    quality: str


class FrequencyReception(BaseModel):
    frequency_mhz: float
    fspl_db: float
    terrain_loss_db: float
    antenna_gain_dbi: float        # RX antenna gain
    tx_antenna_gain_dbi: float     # TX antenna gain
    fresnel_radius_m: float
    reception_table: list[ReceptionTableRow]


class LOSAnalysis(BaseModel):
    status: str
    worst_clearance_m: float
    obstruction_distance_km: float
    obstruction_elevation_m: float
    fresnel_zone_radius_m: float
    fresnel_clearance_pct: float


class PointDetailResponse(BaseModel):
    target: dict
    distance_km: float
    bearing_deg: float
    angle_from_boresight_deg: float
    target_elevation_m: float
    antenna_elevation_m: float
    elevation_profile: list[dict]
    los_analysis: LOSAnalysis
    reception_by_frequency: list[FrequencyReception]


# ── Endpoint ───────────────────────────────────────────────────────────────

@router.post("/point-detail", response_model=PointDetailResponse)
async def point_detail(req: PointDetailRequest):
    ant = req.antenna
    tgt = req.target

    dist_m = haversine_distance(ant.lat, ant.lon, tgt.lat, tgt.lon)
    dist_km = dist_m / 1000.0
    brng = geo_bearing(ant.lat, ant.lon, tgt.lat, tgt.lon)
    off_axis = angle_from_boresight(ant.azimuth_deg, brng)

    ant_elev = dem_manager.get_elevation(ant.lat, ant.lon)
    tgt_elev = dem_manager.get_elevation(tgt.lat, tgt.lon)

    # Build elevation profile (receiver → transmitter)
    raw_profile = dem_manager.get_elevation_profile(
        ant.lat, ant.lon, tgt.lat, tgt.lon, num_points=100
    )

    # LoS analysis with median frequency
    median_freq = sorted(req.frequencies_mhz)[len(req.frequencies_mhz) // 2]
    los = check_los(
        profile=raw_profile,
        tx_height_m=1.5,
        rx_height_m=ant.height_m,
        frequency_mhz=median_freq,
    )

    # Mid-path Fresnel radius for summary
    f1_mid = fresnel_radius_m(dist_km / 2, dist_km / 2, median_freq)

    mode = SignalMode(req.signal_mode) if req.signal_mode in SignalMode._value2member_map_ else SignalMode.ANALOG

    effective_tx_type = ant.tx_antenna_type if ant.tx_antenna_type is not None else AntennaType.DIPOLE_OMNI

    reception_by_freq: list[FrequencyReception] = []
    for freq in req.frequencies_mhz:
        path_loss = fspl_db(dist_km, freq)
        rx_gain = get_antenna_gain(ant.type, off_axis, freq)
        # TX antenna assumed to point toward RX (boresight angle = 0)
        tx_gain = get_antenna_gain(effective_tx_type, 0.0, freq)

        # LoS for this specific frequency
        los_freq = check_los(
            profile=raw_profile,
            tx_height_m=1.5,
            rx_height_m=ant.height_m,
            frequency_mhz=freq,
        )
        terrain_loss = los_freq.diffraction_loss_db
        f1 = fresnel_radius_m(dist_km / 2, dist_km / 2, freq)

        rows: list[ReceptionTableRow] = []
        for pwr_w in SOURCE_POWERS_W:
            src_dbm = watts_to_dbm(pwr_w)
            rx_dbm = src_dbm + tx_gain - path_loss - terrain_loss + rx_gain
            rows.append(ReceptionTableRow(
                source_power_w=pwr_w,
                source_power_dbm=round(src_dbm, 1),
                received_dbm=round(rx_dbm, 1),
                quality=dbm_to_quality(rx_dbm, mode).value,
            ))

        reception_by_freq.append(FrequencyReception(
            frequency_mhz=freq,
            fspl_db=round(path_loss, 1),
            terrain_loss_db=round(terrain_loss, 1),
            antenna_gain_dbi=round(rx_gain, 1),
            tx_antenna_gain_dbi=round(tx_gain, 1),
            fresnel_radius_m=round(f1, 1),
            reception_table=rows,
        ))

    return PointDetailResponse(
        target={"lat": tgt.lat, "lon": tgt.lon},
        distance_km=round(dist_km, 2),
        bearing_deg=round(brng, 1),
        angle_from_boresight_deg=round(off_axis, 1),
        target_elevation_m=round(tgt_elev, 1),
        antenna_elevation_m=round(ant_elev, 1),
        elevation_profile=raw_profile,
        los_analysis=LOSAnalysis(
            status=los.status,
            worst_clearance_m=los.worst_clearance_m,
            obstruction_distance_km=los.obstruction_distance_km,
            obstruction_elevation_m=los.obstruction_elevation_m,
            fresnel_zone_radius_m=los.fresnel_zone_radius_m,
            fresnel_clearance_pct=los.fresnel_clearance_pct,
        ),
        reception_by_frequency=reception_by_freq,
    )
