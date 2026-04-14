import { Marker, Tooltip } from 'react-leaflet'
import L from 'leaflet'
import type { Antenna } from '../types'
import { ANTENNA_TYPE_LABELS } from '../utils/rf'

interface Props {
  antenna: Antenna
  onClick: () => void
}

function makeIcon(color: string, azimuth: number) {
  const size = 28
  const arrow = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <circle cx="${size/2}" cy="${size/2}" r="${size/2 - 2}" fill="${color}" fill-opacity="0.85" stroke="white" stroke-width="1.5"/>
      <g transform="rotate(${azimuth}, ${size/2}, ${size/2})">
        <polygon points="${size/2},4 ${size/2-5},${size-6} ${size/2},${size-10} ${size/2+5},${size-6}" fill="white" opacity="0.9"/>
      </g>
    </svg>
  `
  return L.divIcon({
    html: arrow,
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  })
}

export default function AntennaMarker({ antenna, onClick }: Props) {
  return (
    <Marker
      position={[antenna.lat, antenna.lon]}
      icon={makeIcon(antenna.color, antenna.azimuth_deg)}
      eventHandlers={{ click: onClick }}
    >
      <Tooltip direction="top" offset={[0, -14]} opacity={0.9}>
        <div className="text-xs">
          <div className="font-semibold">{antenna.label}</div>
          <div>Az: {antenna.azimuth_deg}° | {antenna.frequency_mhz} МГц</div>
          <div>{ANTENNA_TYPE_LABELS[antenna.type]}</div>
        </div>
      </Tooltip>
    </Marker>
  )
}
