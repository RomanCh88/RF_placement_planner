/**
 * Client-side RF / geo utilities (mirror of backend math for UI feedback)
 */

const R = 6371000

export function haversineDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const dphi = ((lat2 - lat1) * Math.PI) / 180
  const dlam = ((lon2 - lon1) * Math.PI) / 180
  const a =
    Math.sin(dphi / 2) ** 2 +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dlam / 2) ** 2
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function bearing(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const phi1 = (lat1 * Math.PI) / 180
  const phi2 = (lat2 * Math.PI) / 180
  const dlam = ((lon2 - lon1) * Math.PI) / 180
  const x = Math.sin(dlam) * Math.cos(phi2)
  const y =
    Math.cos(phi1) * Math.sin(phi2) -
    Math.sin(phi1) * Math.cos(phi2) * Math.cos(dlam)
  return ((Math.atan2(x, y) * 180) / Math.PI + 360) % 360
}

export function destinationPoint(
  lat: number, lon: number,
  bearingDeg: number,
  distanceM: number,
): [number, number] {
  const d = distanceM / R
  const brng = (bearingDeg * Math.PI) / 180
  const phi1 = (lat * Math.PI) / 180
  const lam1 = (lon * Math.PI) / 180
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(d) +
    Math.cos(phi1) * Math.sin(d) * Math.cos(brng),
  )
  const lam2 =
    lam1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(phi1),
      Math.cos(d) - Math.sin(phi1) * Math.sin(phi2),
    )
  return [(phi2 * 180) / Math.PI, (lam2 * 180) / Math.PI]
}

export function fspl(distanceKm: number, frequencyMhz: number): number {
  if (distanceKm <= 0 || frequencyMhz <= 0) return 0
  return 20 * Math.log10(distanceKm) + 20 * Math.log10(frequencyMhz) + 32.45
}

export const ANTENNA_TYPE_LABELS: Record<string, string> = {
  log_periodic_100_500: 'Логоперіод 100–500 МГц',
  log_periodic_100_200: 'Логоперіод 100–200 МГц',
  log_periodic_200_500: 'Логоперіод 200–500 МГц',
  yagi_vhf: 'Yagi VHF',
  dipole_omni: 'Диполь (omni)',
  avenger_dji_mavic: 'Avenger (DJI Mavic 2.4/5.8 ГГц)',
}
