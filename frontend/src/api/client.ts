import type {
  Antenna,
  CoverageData,
  PointDetailData,
  ElevationPoint,
  CalculationParams,
} from '../types'

const BASE = import.meta.env.VITE_API_URL ?? ''

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API ${path} failed ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

async function get<T>(path: string, params: Record<string, string | number>): Promise<T> {
  const qs = new URLSearchParams(
    Object.entries(params).map(([k, v]) => [k, String(v)]),
  ).toString()
  const res = await fetch(`${BASE}${path}?${qs}`)
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`API ${path} failed ${res.status}: ${text}`)
  }
  return res.json() as Promise<T>
}

export function fetchCoverage(
  antenna: Antenna,
  calc: CalculationParams,
): Promise<CoverageData> {
  return post<CoverageData>('/api/coverage', {
    antenna: {
      lat: antenna.lat,
      lon: antenna.lon,
      azimuth_deg: antenna.azimuth_deg,
      height_m: antenna.height_m,
      type: antenna.type,
      tx_antenna_type: antenna.tx_antenna_type,
      frequency_mhz: antenna.frequency_mhz,
    },
    calculation: calc,
    signal_mode: calc.signal_mode,
  })
}

export function fetchPointDetail(
  antenna: Antenna,
  targetLat: number,
  targetLon: number,
  frequencies: number[],
): Promise<PointDetailData> {
  return post<PointDetailData>('/api/point-detail', {
    antenna: {
      lat: antenna.lat,
      lon: antenna.lon,
      azimuth_deg: antenna.azimuth_deg,
      height_m: antenna.height_m,
      type: antenna.type,
      tx_antenna_type: antenna.tx_antenna_type,
    },
    target: { lat: targetLat, lon: targetLon },
    frequencies_mhz: frequencies,
    signal_mode: antenna.signal_mode,
  })
}

export async function fetchElevationProfile(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
  points = 200,
): Promise<ElevationPoint[]> {
  const data = await get<{ profile: ElevationPoint[] }>('/api/elevation-profile', {
    lat1, lon1, lat2, lon2, points,
  })
  return data.profile
}
