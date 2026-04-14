"""
GET /api/elevation-profile — Elevation profile between two geographic points
"""

from fastapi import APIRouter, Query
from core.dem import DEMManager

router = APIRouter()
dem_manager = DEMManager()


@router.get("/elevation-profile")
async def elevation_profile(
    lat1: float = Query(..., description="Receiver latitude"),
    lon1: float = Query(..., description="Receiver longitude"),
    lat2: float = Query(..., description="Source latitude"),
    lon2: float = Query(..., description="Source longitude"),
    points: int = Query(default=200, ge=10, le=500),
):
    """Return elevation profile as array of {distance_m, elevation_m, lat, lon}"""
    profile = dem_manager.get_elevation_profile(lat1, lon1, lat2, lon2, num_points=points)
    return {"profile": profile, "num_points": len(profile)}
