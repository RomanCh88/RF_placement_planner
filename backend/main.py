"""
RF Reception Planner — FastAPI backend entry point
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from api.coverage import router as coverage_router
from api.point_detail import router as point_detail_router
from api.elevation import router as elevation_router

app = FastAPI(
    title="RF Reception Planner",
    description="Tactical radio reception planning with terrain analysis",
    version="1.0.0",
)

CORS_ORIGINS = os.environ.get(
    "CORS_ORIGINS", "http://localhost:5173,http://localhost:3000"
).split(",")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(coverage_router, prefix="/api")
app.include_router(point_detail_router, prefix="/api")
app.include_router(elevation_router, prefix="/api")


@app.get("/api/health")
async def health():
    return {"status": "ok", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
