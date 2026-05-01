"""
Antenna models and radiation patterns.
"""

import math
from enum import Enum
from dataclasses import dataclass
from typing import Callable


class AntennaType(str, Enum):
    LOG_PERIODIC_100_500 = "log_periodic_100_500"
    LOG_PERIODIC_100_200 = "log_periodic_100_200"
    LOG_PERIODIC_200_500 = "log_periodic_200_500"
    YAGI_VHF = "yagi_vhf"
    DIPOLE_OMNI = "dipole_omni"
    AVENGER_DJI_MAVIC = "avenger_dji_mavic"


@dataclass
class AntennaModel:
    name: str
    gain_dbi: float        # Peak gain
    beamwidth_h: float     # Horizontal beamwidth degrees (-3 dB)
    beamwidth_v: float     # Vertical beamwidth degrees (-3 dB)
    front_to_back: float   # Front-to-back ratio dB
    freq_min_mhz: float
    freq_max_mhz: float


# ── Built-in antenna library ───────────────────────────────────────────────

ANTENNA_LIBRARY: dict[AntennaType, AntennaModel] = {
    AntennaType.LOG_PERIODIC_100_500: AntennaModel(
        name="Log-Periodic 100–500 MHz",
        gain_dbi=7.0,
        beamwidth_h=65.0,
        beamwidth_v=50.0,
        front_to_back=15.0,
        freq_min_mhz=100.0,
        freq_max_mhz=500.0,
    ),
    AntennaType.LOG_PERIODIC_100_200: AntennaModel(
        name="Log-Periodic 100–200 MHz",
        gain_dbi=6.5,
        beamwidth_h=70.0,
        beamwidth_v=55.0,
        front_to_back=12.0,
        freq_min_mhz=100.0,
        freq_max_mhz=200.0,
    ),
    AntennaType.LOG_PERIODIC_200_500: AntennaModel(
        name="Log-Periodic 200–500 MHz",
        gain_dbi=7.5,
        beamwidth_h=60.0,
        beamwidth_v=45.0,
        front_to_back=18.0,
        freq_min_mhz=200.0,
        freq_max_mhz=500.0,
    ),
    AntennaType.YAGI_VHF: AntennaModel(
        name="Yagi VHF",
        gain_dbi=9.0,
        beamwidth_h=50.0,
        beamwidth_v=40.0,
        front_to_back=20.0,
        freq_min_mhz=136.0,
        freq_max_mhz=174.0,
    ),
    AntennaType.DIPOLE_OMNI: AntennaModel(
        name="Dipole (omni)",
        gain_dbi=2.15,
        beamwidth_h=360.0,
        beamwidth_v=75.0,
        front_to_back=0.0,
        freq_min_mhz=100.0,
        freq_max_mhz=500.0,
    ),
    AntennaType.AVENGER_DJI_MAVIC: AntennaModel(
        name="Avenger (DJI Mavic 2.4/5.8 GHz)",
        gain_dbi=13.0,
        beamwidth_h=50.0,
        beamwidth_v=50.0,
        front_to_back=20.0,
        freq_min_mhz=2400.0,
        freq_max_mhz=5800.0,
    ),
}


def _beamwidth_scale(model: AntennaModel, frequency_mhz: float) -> float:
    """
    Log-periodic beamwidth narrows at higher frequencies.
    Returns a scale factor relative to nominal beamwidth.
    """
    if model.freq_max_mhz == model.freq_min_mhz:
        return 1.0
    freq_center = (model.freq_min_mhz + model.freq_max_mhz) / 2.0
    return freq_center / max(frequency_mhz, model.freq_min_mhz)


def get_antenna_gain(
    antenna_type: AntennaType,
    angle_from_boresight: float,
    frequency_mhz: float,
) -> float:
    """
    Return antenna gain (dBi) for a given angle from boresight.

    angle_from_boresight: 0° = pointing directly at source, ±180° = behind antenna.
    Uses analytical approximation:
      - Main lobe: cos^n roll-off
      - Side lobes: ~-15 dBi relative
      - Back lobe: gain - front_to_back
    """
    model = ANTENNA_LIBRARY[antenna_type]

    # Omni antenna: constant gain (slight elevation null ignored)
    if model.beamwidth_h >= 359.0:
        return model.gain_dbi

    # Normalise angle to [0, 180]
    angle = abs(((angle_from_boresight + 180) % 360) - 180)

    # Effective half-beamwidth accounting for frequency
    scale = _beamwidth_scale(model, frequency_mhz)
    half_bw = (model.beamwidth_h / 2.0) * scale

    if angle <= half_bw:
        # Main lobe: cos^n model
        # Find n such that gain drops 3 dB at half_bw
        # cos^n(half_bw) = 0.5  =>  n = log(0.5) / log(cos(half_bw))
        cos_hw = math.cos(math.radians(half_bw))
        if cos_hw <= 0:
            return model.gain_dbi
        try:
            n = math.log(0.5) / math.log(cos_hw)
        except (ValueError, ZeroDivisionError):
            n = 2.0
        gain = model.gain_dbi + 10 * math.log10(
            max(math.cos(math.radians(angle)) ** n, 1e-6)
        )
        return gain

    elif angle <= 90.0:
        # Side lobe region: approximately -15 dB below peak
        return model.gain_dbi - 15.0

    else:
        # Back lobe: attenuated by front-to-back ratio
        return model.gain_dbi - model.front_to_back
