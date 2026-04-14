import type { ElevationPoint } from '../types'
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, ReferenceLine,
} from 'recharts'

interface Props {
  profile: ElevationPoint[]
  obstructionDistanceKm?: number
}

export default function ElevationProfile({ profile, obstructionDistanceKm }: Props) {
  if (!profile.length) return null

  const data = profile.map((p) => ({
    dist: Math.round(p.distance_m / 100) / 10,
    elev: Math.round(p.elevation_m),
  }))

  const minElev = Math.min(...data.map((d) => d.elev)) - 20
  const maxElev = Math.max(...data.map((d) => d.elev)) + 30

  return (
    <div className="w-full h-24">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
          <XAxis
            dataKey="dist"
            tick={{ fontSize: 9, fill: '#9ca3af' }}
            tickFormatter={(v) => `${v}km`}
            interval="preserveStartEnd"
          />
          <YAxis
            domain={[minElev, maxElev]}
            tick={{ fontSize: 9, fill: '#9ca3af' }}
            tickFormatter={(v) => `${v}m`}
          />
          <Tooltip
            contentStyle={{ background: '#1f2937', border: 'none', fontSize: 11 }}
            formatter={(v: number) => [`${v} м`, 'Висота']}
            labelFormatter={(l) => `${l} км`}
          />
          {obstructionDistanceKm != null && (
            <ReferenceLine
              x={Math.round(obstructionDistanceKm * 10) / 10}
              stroke="#f97316"
              strokeDasharray="3 3"
              label={{ value: '!', fill: '#f97316', fontSize: 10 }}
            />
          )}
          <Area
            type="monotone"
            dataKey="elev"
            stroke="#6b7280"
            fill="#374151"
            strokeWidth={1.5}
            dot={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
