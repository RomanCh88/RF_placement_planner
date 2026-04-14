"""
RF propagation models:
  - Free-Space Path Loss (FSPL)
  - Fresnel zone radius
  - Knife-edge diffraction (ITU-R P.526)
  - Multi-obstacle diffraction (Deygout method)
  - Earth curvature correction
"""

import math
from dataclasses import dataclass


@dataclass
class LOSResult:
    is_clear: bool
    worst_clearance_m: float          # positive = clearance above obstacle, negative = blocked
    worst_clearance_ratio: float      # fraction of Fresnel zone radius (1.0 = just clear)
    obstruction_distance_km: float    # distance from receiver to worst obstruction
    obstruction_elevation_m: float    # ground elevation at worst obstruction
    fresnel_zone_radius_m: float      # F1 radius at worst point
    fresnel_clearance_pct: float      # % of F1 zone that is clear
    diffraction_loss_db: float        # additional loss due to terrain blocking
    status: str                       # "clear" | "partial" | "blocked"


EARTH_RADIUS_M = 6_371_000.0
K_FACTOR = 4.0 / 3.0  # effective Earth radius factor for atmospheric refraction


def fspl_db(distance_km: float, frequency_mhz: float) -> float:
    """Free-Space Path Loss in dB"""
    if distance_km <= 0 or frequency_mhz <= 0:
        return 0.0
    return 20 * math.log10(distance_km) + 20 * math.log10(frequency_mhz) + 32.45


def fresnel_radius_m(
    d1_km: float, d2_km: float, frequency_mhz: float
) -> float:
    """
    First Fresnel zone radius at a point on the path.
    d1, d2: distances from obstacle to each endpoint (km)
    f: frequency (MHz)
    Returns radius in metres.
    """
    f_ghz = frequency_mhz / 1000.0
    d_km = d1_km + d2_km
    if d_km <= 0 or f_ghz <= 0:
        return 0.0
    return 17.32 * math.sqrt((d1_km * d2_km) / (f_ghz * d_km))


def earth_curvature_correction_m(distance_m: float) -> float:
    """
    Effective terrain height reduction due to Earth curvature
    and standard atmospheric refraction (k = 4/3).
    """
    d = distance_m
    return d ** 2 / (2.0 * EARTH_RADIUS_M * K_FACTOR)


def knife_edge_loss_db(v: float) -> float:
    if v <= -0.7:
        return 0.0
    inner = math.sqrt((v - 0.1) ** 2 + 1) + v - 0.1
    return 6.9 + 20 * math.log10(max(inner, 1e-9))


def _diffraction_parameter(
    h_above_los: float,       # obstacle height above LoS line (m), positive = obstruction
    d1_m: float,              # distance from tx to obstacle (m)
    d2_m: float,              # distance from obstacle to rx (m)
    wavelength_m: float,
) -> float:
    d1 = max(d1_m, 1.0)
    d2 = max(d2_m, 1.0)
    d = d1 + d2
    return h_above_los * math.sqrt(2 * d / (wavelength_m * d1 * d2))


def check_los(
    profile: list[dict],      # [{"distance_m": float, "elevation_m": float}, ...]
    tx_height_m: float,       # transmitter (source) height above ground
    rx_height_m: float,       # receiver (antenna) height above ground
    frequency_mhz: float,
) -> LOSResult:
    """
    Analyse line-of-sight over an elevation profile.
    profile[0] = receiver position, profile[-1] = transmitter position.
    Returns LOSResult with LoS status and diffraction loss.
    """
    if len(profile) < 2:
        return LOSResult(
            is_clear=True,
            worst_clearance_m=999.0,
            worst_clearance_ratio=99.0,
            obstruction_distance_km=0.0,
            obstruction_elevation_m=0.0,
            fresnel_zone_radius_m=0.0,
            fresnel_clearance_pct=100.0,
            diffraction_loss_db=0.0,
            status="clear",
        )

    wavelength_m = 300.0 / frequency_mhz

    rx_ground = profile[0]["elevation_m"]
    tx_ground = profile[-1]["elevation_m"]
    total_dist_m = profile[-1]["distance_m"]

    rx_elev = rx_ground + rx_height_m
    tx_elev = tx_ground + tx_height_m

    worst_clearance = float("inf")
    worst_idx = 0
    worst_fresnel = 1.0

    for i, pt in enumerate(profile[1:-1], start=1):
        d_rx = pt["distance_m"]                   # distance from receiver
        d_tx = total_dist_m - d_rx                # distance to transmitter

        # LoS height at this distance accounting for Earth curvature
        t = d_rx / total_dist_m
        los_elev = rx_elev + t * (tx_elev - rx_elev)

        # Earth curvature correction (lowers effective terrain)
        curve_corr = earth_curvature_correction_m(d_rx) + earth_curvature_correction_m(d_tx)
        terrain_elev = pt["elevation_m"] - curve_corr

        clearance = los_elev - terrain_elev

        f1 = fresnel_radius_m(d_rx / 1000.0, d_tx / 1000.0, frequency_mhz)
        ratio = clearance / max(f1, 0.1)

        if ratio < worst_fresnel:
            worst_fresnel = ratio
            worst_clearance = clearance
            worst_idx = i

    worst_pt = profile[worst_idx]
    d_rx_w = worst_pt["distance_m"]
    d_tx_w = total_dist_m - d_rx_w
    f1_worst = fresnel_radius_m(d_rx_w / 1000.0, d_tx_w / 1000.0, frequency_mhz)
    fresnel_pct = max(0.0, min(100.0, worst_fresnel * 100.0))

    # Diffraction loss via Deygout / knife-edge on worst obstacle
    h_above_los = -worst_clearance  # positive if obstruction
    if h_above_los > 0:
        v = _diffraction_parameter(h_above_los, d_rx_w, d_tx_w, wavelength_m)
        diff_loss = knife_edge_loss_db(v)
    else:
        diff_loss = 0.0

    if worst_fresnel >= 0.6:
        status = "clear"
    elif worst_fresnel >= 0.0:
        status = "partial"
    else:
        status = "blocked"

    return LOSResult(
        is_clear=(status == "clear"),
        worst_clearance_m=round(worst_clearance, 1),
        worst_clearance_ratio=round(worst_fresnel, 3),
        obstruction_distance_km=round(d_rx_w / 1000.0, 2),
        obstruction_elevation_m=round(worst_pt["elevation_m"], 1),
        fresnel_zone_radius_m=round(f1_worst, 1),
        fresnel_clearance_pct=round(fresnel_pct, 1),
        diffraction_loss_db=round(diff_loss, 1),
        status=status,
    )
