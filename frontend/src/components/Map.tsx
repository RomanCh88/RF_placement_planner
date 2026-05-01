import { useRef, useCallback, useEffect } from 'react'
import { MapContainer, TileLayer, useMapEvents } from 'react-leaflet'
import type { Map as LeafletMap, LeafletMouseEvent } from 'leaflet'
import type { Antenna, CalculationParams } from '../types'
import { useAntennaPlacement } from '../hooks/useAntennaPlacement'
import { useCoverage } from '../hooks/useCoverage'
import { usePointDetail } from '../hooks/usePointDetail'
import AntennaMarker from './AntennaMarker'
import CoverageOverlay from './CoverageOverlay'
import AntennaConfigPanel from './AntennaConfigPanel'
import PointDetailPanel from './PointDetailPanel'
import AntennaList from './AntennaList'
import { ANTENNA_COLORS } from '../utils/colors'
import type { AntennaType } from '../types'

let antennaCounter = 0

function genId() {
  return `ant-${++antennaCounter}-${Date.now()}`
}

function MapClickHandler({
  onMouseDown,
  onMouseMove,
  onMouseUp,
  onRightClick,
  placementActive,
}: {
  onMouseDown: (lat: number, lon: number, cx: number, cy: number) => void
  onMouseMove: (cx: number, cy: number) => void
  onMouseUp: () => void
  onRightClick: (lat: number, lon: number) => void
  placementActive: boolean
}) {
  useMapEvents({
    mousedown(e: LeafletMouseEvent) {
      if ((e.originalEvent as MouseEvent).button !== 0) return
      onMouseDown(e.latlng.lat, e.latlng.lng, e.originalEvent.clientX, e.originalEvent.clientY)
    },
    contextmenu(e: LeafletMouseEvent) {
      onRightClick(e.latlng.lat, e.latlng.lng)
    },
  })

  useEffect(() => {
    const onMove = (e: MouseEvent) => onMouseMove(e.clientX, e.clientY)
    const onUp = () => onMouseUp()
    if (placementActive) {
      window.addEventListener('mousemove', onMove)
      window.addEventListener('mouseup', onUp)
    }
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [placementActive, onMouseMove, onMouseUp])

  return null
}

export default function Map() {
  const mapRef = useRef<LeafletMap | null>(null)
  const [antennas, setAntennas] = useAntennasState()
  const { placement, pendingAntenna, handleMouseDown, handleMouseMove, handleMouseUp, cancelPending } =
    useAntennaPlacement(mapRef)
  const { coverageMap, requestCoverage, clearCoverage } = useCoverage()
  const { detail, loading: detailLoading, requestDetail, clearDetail } = usePointDetail()
  const [detailAntenna, setDetailAntenna] = useAntennaForDetail()
  const [showCombined, setShowCombined] = useToggle(false)
  const [statusMsg, setStatusMsg] = useStatusMsg()

  const handleConfirmAntenna = useCallback(
    (params: {
      azimuth: number; height: number; type: AntennaType; txAntennaType: AntennaType; frequency: number; calc: CalculationParams
    }) => {
      if (!pendingAntenna) return
      const id = genId()
      const colorIdx = antennas.length % ANTENNA_COLORS.length
      const ant: Antenna = {
        id,
        lat: pendingAntenna.lat,
        lon: pendingAntenna.lon,
        azimuth_deg: params.azimuth,
        height_m: params.height,
        type: params.type,
        tx_antenna_type: params.txAntennaType,
        frequency_mhz: params.frequency,
        signal_mode: params.calc.signal_mode,
        label: `Ant-${antennaCounter}`,
        color: ANTENNA_COLORS[colorIdx],
        visible: true,
      }
      setAntennas((prev) => [...prev, ant])
      cancelPending()
      setStatusMsg('Розраховую покриття...')
      requestCoverage(ant, params.calc).then(() => {
        const state = coverageMap[ant.id]
        if (state?.error) setStatusMsg('Помилка розрахунку: ' + state.error)
        else setStatusMsg(null)
      })
    },
    [pendingAntenna, antennas.length, cancelPending, requestCoverage, setAntennas, setStatusMsg],
  )

  const handleMapMouseDown = useCallback(
    (lat: number, lon: number, cx: number, cy: number) => {
      handleMouseDown(lat, lon, cx, cy)
    },
    [handleMouseDown],
  )

  const coverageList = antennas
    .filter((a) => a.visible && coverageMap[a.id]?.data)
    .map((a) => ({ data: coverageMap[a.id].data!, color: a.color }))

  return (
    <div className="flex h-full bg-gray-950 text-white">
      {/* Sidebar */}
      <div className="w-52 flex-shrink-0 border-r border-gray-700 bg-gray-900 flex flex-col overflow-hidden">
        <AntennaList
          antennas={antennas}
          onToggleVisible={(id) =>
            setAntennas((prev) => prev.map((a) => (a.id === id ? { ...a, visible: !a.visible } : a)))
          }
          onEdit={(id) => {
            const ant = antennas.find((a) => a.id === id)
            if (!ant) return
            // Re-request coverage with same antenna
            const calc: CalculationParams = { radius_km: 20, resolution_deg: 2, radial_step_m: 200, source_power_w: 5, source_height_m: 1.5, signal_mode: ant.signal_mode }
            setStatusMsg('Розраховую покриття...')
            requestCoverage(ant, calc).then(() => setStatusMsg(null))
          }}
          onDelete={(id) => {
            setAntennas((prev) => prev.filter((a) => a.id !== id))
            clearCoverage(id)
          }}
          onAdd={() => setStatusMsg('Натисніть і потягніть на карті для встановлення антени')}
          showCombined={showCombined}
          onToggleCombined={() => setShowCombined((v) => !v)}
        />
      </div>

      {/* Map area */}
      <div className="flex-1 relative">
        {/* Status bar */}
        <div className="absolute bottom-0 left-0 right-0 bg-gray-900/80 border-t border-gray-700 px-3 py-1 text-[10px] text-gray-400 z-[600] flex justify-between">
          <span>{statusMsg ?? (placement.active ? `Az: ${placement.currentAzimuth ?? 0}°` : 'Готово')}</span>
          {Object.values(coverageMap).some((c) => c.loading) && (
            <span className="text-yellow-400 animate-pulse">Розрахунок...</span>
          )}
        </div>

        {/* Azimuth drag line */}
        {placement.active && placement.startPx && placement.currentPx && (
          <svg className="azimuth-svg" width="100%" height="100%">
            <line
              x1={placement.startPx.x} y1={placement.startPx.y}
              x2={placement.currentPx.x} y2={placement.currentPx.y}
              stroke="white" strokeWidth={2} strokeDasharray="6,3"
            />
            <text x={placement.currentPx.x + 8} y={placement.currentPx.y - 6}
              fill="white" fontSize={12} fontFamily="monospace">
              Az: {placement.currentAzimuth ?? 0}°
            </text>
          </svg>
        )}

        <MapContainer
          center={[48.72, 36.15]}
          zoom={11}
          style={{ width: '100%', height: '100%' }}
          ref={mapRef}
          zoomControl={true}
          dragging={!placement.active}
        >
          <TileLayer
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            maxZoom={19}
          />

          <MapClickHandler
            onMouseDown={handleMapMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onRightClick={(lat, lon) => {
              if (antennas.length === 0) return
              const primary = antennas.find((a) => a.visible) ?? antennas[0]
              setDetailAntenna(primary)
              requestDetail(primary, lat, lon)
            }}
            placementActive={placement.active}
          />

          {antennas.map((ant) => (
            <AntennaMarker
              key={ant.id}
              antenna={ant}
              onClick={() => {
                setDetailAntenna(ant)
              }}
            />
          ))}

          <CoverageOverlay coverageDataList={coverageList} showCombined={showCombined} />
        </MapContainer>

        {/* Antenna config modal */}
        {pendingAntenna && (
          <AntennaConfigPanel
            lat={pendingAntenna.lat}
            lon={pendingAntenna.lon}
            initialAzimuth={pendingAntenna.azimuth}
            onConfirm={handleConfirmAntenna}
            onCancel={cancelPending}
          />
        )}

        {/* Point detail panel */}
        {detail && detailAntenna && (
          <PointDetailPanel
            detail={detail}
            antenna={detailAntenna}
            onClose={clearDetail}
          />
        )}
        {detailLoading && (
          <div className="absolute right-0 top-0 w-80 h-20 bg-gray-900/80 border-l border-gray-700 flex items-center justify-center text-sm text-gray-400">
            Завантаження деталей...
          </div>
        )}
      </div>
    </div>
  )
}

// ── Tiny local state helpers ───────────────────────────────────────────────
import { useState } from 'react'

function useAntennasState() {
  return useState<Antenna[]>([])
}

function useAntennaForDetail() {
  return useState<Antenna | null>(null)
}

function useToggle(initial: boolean): [boolean, React.Dispatch<React.SetStateAction<boolean>>] {
  return useState(initial)
}

function useStatusMsg(): [string | null, (msg: string | null) => void] {
  const [msg, setMsg] = useState<string | null>('Натисніть і потягніть на карті для встановлення антени')
  return [msg, setMsg]
}
