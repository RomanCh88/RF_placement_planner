export type AntennaType =
  | 'log_periodic_100_500'
  | 'log_periodic_100_200'
  | 'log_periodic_200_500'
  | 'yagi_vhf'
  | 'dipole_omni'
  | 'avenger_dji_mavic'

export type SignalQuality = 'strong' | 'usable' | 'marginal' | 'weak' | 'none'
export type LOSStatus = 'clear' | 'partial' | 'blocked'
export type SignalMode = 'analog' | 'dmr_encrypted'

export interface Antenna {
  id: string
  lat: number
  lon: number
  azimuth_deg: number
  height_m: number
  type: AntennaType
  tx_antenna_type: AntennaType
  frequency_mhz: number
  signal_mode: SignalMode
  label: string
  color: string
  visible: boolean
}

export interface CoveragePoint {
  distance_m: number
  lat: number
  lon: number
  received_power_dbm: number
  signal_quality: SignalQuality
  los_status: LOSStatus
}

export interface BearingSection {
  bearing_deg: number
  points: CoveragePoint[]
}

export interface CoverageData {
  center: { lat: number; lon: number }
  azimuth_deg: number
  coverage: BearingSection[]
  calculation_time_ms: number
  dem_tiles_used: string[]
}

export interface ElevationPoint {
  distance_m: number
  elevation_m: number
  lat: number
  lon: number
}

export interface LOSAnalysis {
  status: LOSStatus
  worst_clearance_m: number
  obstruction_distance_km: number
  obstruction_elevation_m: number
  fresnel_zone_radius_m: number
  fresnel_clearance_pct: number
}

export interface ReceptionTableRow {
  source_power_w: number
  source_power_dbm: number
  received_dbm: number
  quality: SignalQuality
}

export interface FrequencyReception {
  frequency_mhz: number
  fspl_db: number
  terrain_loss_db: number
  antenna_gain_dbi: number
  tx_antenna_gain_dbi: number
  fresnel_radius_m: number
  reception_table: ReceptionTableRow[]
}

export interface PointDetailData {
  target: { lat: number; lon: number }
  distance_km: number
  bearing_deg: number
  angle_from_boresight_deg: number
  target_elevation_m: number
  antenna_elevation_m: number
  elevation_profile: ElevationPoint[]
  los_analysis: LOSAnalysis
  reception_by_frequency: FrequencyReception[]
}

export interface CalculationParams {
  radius_km: number
  resolution_deg: number
  radial_step_m: number
  source_power_w: number
  source_height_m: number
  signal_mode: SignalMode
}
