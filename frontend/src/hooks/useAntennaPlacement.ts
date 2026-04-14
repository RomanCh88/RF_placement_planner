import { useState, useCallback, useRef } from 'react'
import type { Map as LeafletMap } from 'leaflet'
import { bearing } from '../utils/rf'

export interface PlacementState {
  active: boolean
  startLat: number | null
  startLon: number | null
  currentAzimuth: number | null
  /** pixel coords for SVG line */
  startPx: { x: number; y: number } | null
  currentPx: { x: number; y: number } | null
}

export function useAntennaPlacement(mapRef: React.RefObject<LeafletMap | null>) {
  const [placement, setPlacement] = useState<PlacementState>({
    active: false,
    startLat: null,
    startLon: null,
    currentAzimuth: null,
    startPx: null,
    currentPx: null,
  })

  const [pendingAntenna, setPendingAntenna] = useState<{
    lat: number
    lon: number
    azimuth: number
  } | null>(null)

  const handleMouseDown = useCallback(
    (lat: number, lon: number, clientX: number, clientY: number) => {
      const map = mapRef.current
      if (!map) return
      const container = map.getContainer()
      const rect = container.getBoundingClientRect()
      setPlacement({
        active: true,
        startLat: lat,
        startLon: lon,
        currentAzimuth: 0,
        startPx: { x: clientX - rect.left, y: clientY - rect.top },
        currentPx: { x: clientX - rect.left, y: clientY - rect.top },
      })
    },
    [mapRef],
  )

  const handleMouseMove = useCallback(
    (clientX: number, clientY: number) => {
      const map = mapRef.current
      if (!map) return
      setPlacement((prev) => {
        if (!prev.active || prev.startLat == null || prev.startLon == null) return prev
        const container = map.getContainer()
        const rect = container.getBoundingClientRect()
        const px = { x: clientX - rect.left, y: clientY - rect.top }
        const latlng = map.containerPointToLatLng([px.x, px.y])
        const az = bearing(prev.startLat, prev.startLon, latlng.lat, latlng.lng)
        return { ...prev, currentAzimuth: Math.round(az), currentPx: px }
      })
    },
    [mapRef],
  )

  const handleMouseUp = useCallback(() => {
    setPlacement((prev) => {
      if (prev.active && prev.startLat != null && prev.startLon != null) {
        setPendingAntenna({
          lat: prev.startLat,
          lon: prev.startLon,
          azimuth: prev.currentAzimuth ?? 0,
        })
      }
      return {
        active: false,
        startLat: null,
        startLon: null,
        currentAzimuth: null,
        startPx: null,
        currentPx: null,
      }
    })
  }, [])

  const cancelPending = useCallback(() => setPendingAntenna(null), [])

  return { placement, pendingAntenna, handleMouseDown, handleMouseMove, handleMouseUp, cancelPending }
}
