"""
Main RF reception calculation engine.
Combines DEM, propagation models, and antenna patterns into a single result.
"""

import math
from dataclasses import dataclass
from enum import Enum

from .propagation import fspl_db, check_los
from .antenna import AntennaType, get_antenna_gain
from .dem import bearing as geo_bearing


class SignalQuality(str, Enum):
    STRONG = "strong"      # > -80 dBm
    USABLE = "usable"      # -80 to -95 dBm
    MARGINAL = "marginal"  # -95 to -105 dBm
    WEAK = "weak"          # -105 to -115 dBm
    NONE = "none"          # < -115 dBm


def dbm_to_quality(dbm: float) -> SignalQuality:
    if dbm > -80:
        return SignalQuality.STRONG
    elif dbm > -95:
        return SignalQuality.USABLE
    elif dbm > -105:
        return SignalQuality.MARGINAL
    elif dbm > -115:
        return SignalQuality.WEAK
    else:
        return SignalQuality.NONE


def watts_to_dbm(watts: float) -> float:
    return 10 * math.log10(max(watts, 1e-12) * 1000)


@dataclass
class ReceptionResult:
    received_power_dbm: float
    fspl_db: float
    terrain_loss_db: float
    antenna_gain_dbi: float
    fresnel_clearance_pct: float
    los_status: str
    signal_quality: SignalQuality


def calculate_received_power(
    source_power_w: float,
    distance_km: float,
    frequency_mhz: float,
    elevation_profile: list[dict],
    antenna_type: AntennaType,
    angle_from_boresight: float,
    rx_height_m: float,
    tx_height_m: float = 1.5,
) -> ReceptionResult:
    """
    Compute received signal level at the antenna.

    received_power = source_power - FSPL - terrain_loss + antenna_gain
    """
    source_dbm = watts_to_dbm(source_power_w)
    path_loss = fspl_db(distance_km, frequency_mhz)
    ant_gain = get_antenna_gain(antenna_type, angle_from_boresight, frequency_mhz)

    los = check_los(
        profile=elevation_profile,
        tx_height_m=tx_height_m,
        rx_height_m=rx_height_m,
        frequency_mhz=frequency_mhz,
    )
    terrain_loss = los.diffraction_loss_db

    received = source_dbm - path_loss - terrain_loss + ant_gain

    return ReceptionResult(
        received_power_dbm=round(received, 1),
        fspl_db=round(path_loss, 1),
        terrain_loss_db=round(terrain_loss, 1),
        antenna_gain_dbi=round(ant_gain, 1),
        fresnel_clearance_pct=los.fresnel_clearance_pct,
        los_status=los.status,
        signal_quality=dbm_to_quality(received),
    )


def angle_from_boresight(
    antenna_azimuth_deg: float,
    target_bearing_deg: float,
) -> float:
    """
    Compute the angle between the antenna boresight and the target direction.
    Returns a value in [-180, 180].
    """
    diff = (target_bearing_deg - antenna_azimuth_deg + 360) % 360
    if diff > 180:
        diff -= 360
    return diff
