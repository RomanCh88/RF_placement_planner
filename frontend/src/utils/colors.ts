import type { SignalQuality } from '../types'

/**
 * Map signal quality / dBm level to RGBA colour for the coverage overlay.
 */

export const QUALITY_COLORS: Record<SignalQuality, string> = {
  strong: '#22c55e',   // green-500
  usable: '#eab308',   // yellow-500
  marginal: '#f97316', // orange-500
  weak: '#ef4444',     // red-500
  none: 'transparent',
}

export const QUALITY_RGBA: Record<SignalQuality, [number, number, number, number]> = {
  strong:   [34,  197, 94,  140],
  usable:   [234, 179, 8,   130],
  marginal: [249, 115, 22,  120],
  weak:     [239, 68,  68,  100],
  none:     [0,   0,   0,   0],
}

export function dbmToQuality(dbm: number): SignalQuality {
  if (dbm > -80)  return 'strong'
  if (dbm > -95)  return 'usable'
  if (dbm > -105) return 'marginal'
  if (dbm > -115) return 'weak'
  return 'none'
}

export const QUALITY_LABELS: Record<SignalQuality, string> = {
  strong:   'Впевнений (> -80 дБм)',
  usable:   'Робочий (-80…-95 дБм)',
  marginal: 'На межі (-95…-105 дБм)',
  weak:     'Слабкий (-105…-115 дБм)',
  none:     'Глухо (< -115 дБм)',
}

export const QUALITY_ICONS: Record<SignalQuality, string> = {
  strong:   '✅',
  usable:   '✅',
  marginal: '⚠️',
  weak:     '❌',
  none:     '❌',
}

export const ANTENNA_COLORS = [
  '#3b82f6', // blue
  '#a855f7', // purple
  '#ec4899', // pink
  '#14b8a6', // teal
  '#f59e0b', // amber
  '#6366f1', // indigo
]
