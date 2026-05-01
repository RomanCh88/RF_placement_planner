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
    STRONG = "strong"
    USABLE = "usable"
    MARGINAL = "marginal"
    WEAK = "weak"
    NONE = "none"


class SignalMode(str, Enum):
    ANALOG = "analog"
    DMR_ENCRYPTED = "dmr_encrypted"


# Thresholds: list of (min_dbm, quality) ordered strongest first.
# Analog FM: gradual degradation; -115 dBm is noise floor for most receivers.
# DMR encrypted: digital cliff effect + encryption needs reliable packet stream,
#   requiring ~15 dBm more headroom than analog voice.
_THRESHOLDS: dict[SignalMode, list[tuple[float, SignalQuality]]] = {
    SignalMode.ANALOG: [
        (-80,  SignalQuality.STRONG),    # clear FM, full quieting
        (-95,  SignalQuality.USABLE),    # usable FM
        (-105, SignalQuality.MARGINAL),  # noisy but intelligible
        (-115, SignalQuality.WEAK),      # barely usable
    ],
    SignalMode.DMR_ENCRYPTED: [
        (-100, SignalQuality.STRONG),    # BER < 1 %, encryption always reliable
        (-107, SignalQuality.USABLE),    # BER < 5 %, encryption reliable
        (-113, SignalQuality.MARGINAL),  # BER 5–10 %, encryption intermittent
        (-118, SignalQuality.WEAK),      # above digital cliff, encryption fails
    ],
}


def dbm_to_quality(dbm: float, mode: SignalMode = SignalMode.ANALOG) -> SignalQuality:
    for threshold, quality in _THRESHOLDS[mode]:
        if dbm > threshold:
            return quality
    return SignalQuality.NONE


def watts_to_dbm(watts: float) -> float:
    return 10 * math.log10(max(watts, 1e-12) * 1000)


@dataclass
class ReceptionResult:
    received_power_dbm: float
    fspl_db: float
    terrain_loss_db: float
    antenna_gain_dbi: float       # RX antenna gain
    tx_antenna_gain_dbi: float    # TX antenna gain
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
    signal_mode: SignalMode = SignalMode.ANALOG,
    tx_antenna_type: AntennaType | None = None,
) -> ReceptionResult:
    """
    Compute received signal level at the antenna.

    received_power = source_power + tx_antenna_gain - FSPL - terrain_loss + rx_antenna_gain

    tx_antenna_type: optional antenna on the transmitter side.
    TX antenna is assumed to point toward the RX (angle = 0° from boresight).
    """
    source_dbm = watts_to_dbm(source_power_w)
    path_loss = fspl_db(distance_km, frequency_mhz)
    rx_gain = get_antenna_gain(antenna_type, angle_from_boresight, frequency_mhz)

    # TX antenna gain: assume TX points toward RX (boresight angle = 0)
    effective_tx_type = tx_antenna_type if tx_antenna_type is not None else AntennaType.DIPOLE_OMNI
    tx_gain = get_antenna_gain(effective_tx_type, 0.0, frequency_mhz)

    los = check_los(
        profile=elevation_profile,
        tx_height_m=tx_height_m,
        rx_height_m=rx_height_m,
        frequency_mhz=frequency_mhz,
    )
    terrain_loss = los.diffraction_loss_db

    received = source_dbm + tx_gain - path_loss - terrain_loss + rx_gain

    return ReceptionResult(
        received_power_dbm=round(received, 1),
        fspl_db=round(path_loss, 1),
        terrain_loss_db=round(terrain_loss, 1),
        antenna_gain_dbi=round(rx_gain, 1),
        tx_antenna_gain_dbi=round(tx_gain, 1),
        fresnel_clearance_pct=los.fresnel_clearance_pct,
        los_status=los.status,
        signal_quality=dbm_to_quality(received, signal_mode),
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
