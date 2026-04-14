import { useEffect, useRef } from 'react'
import { useMap } from 'react-leaflet'
import type { CoverageData, SignalQuality } from '../types'
import { QUALITY_RGBA } from '../utils/colors'

interface Props {
  coverageDataList: { data: CoverageData; color: string }[]
  showCombined: boolean
}

export default function CoverageOverlay({ coverageDataList, showCombined }: Props) {
  const map = useMap()
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  // One-time setup: create canvas and attach to map container
  useEffect(() => {
    const container = map.getContainer()
    const canvas = document.createElement('canvas')
    canvas.style.position = 'absolute'
    canvas.style.top = '0'
    canvas.style.left = '0'
    canvas.style.pointerEvents = 'none'
    canvas.style.zIndex = '400'
    container.appendChild(canvas)
    canvasRef.current = canvas

    return () => {
      canvas.remove()
      canvasRef.current = null
    }
  }, [map])

  // Redraw whenever coverage data or map view changes
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const redraw = () => {
      const container = map.getContainer()
      canvas.width = container.clientWidth
      canvas.height = container.clientHeight

      const ctx = canvas.getContext('2d')
      if (!ctx) return
      ctx.clearRect(0, 0, canvas.width, canvas.height)

      if (coverageDataList.length === 0) return

      const alpha = showCombined && coverageDataList.length > 1 ? 0.35 : 0.55

      for (const { data } of coverageDataList) {
        drawCoverage(ctx, map, data, alpha)
      }
    }

    redraw()

    map.on('move zoom moveend zoomend resize', redraw)
    return () => {
      map.off('move zoom moveend zoomend resize', redraw)
    }
  }, [map, coverageDataList, showCombined])

  return null
}

function drawCoverage(
  ctx: CanvasRenderingContext2D,
  map: ReturnType<typeof useMap>,
  data: CoverageData,
  alpha: number,
) {
  const { coverage } = data
  if (!coverage.length) return

  const numBearings = coverage.length
  const degPerBearing = 360 / numBearings

  for (const section of coverage) {
    const b1 = (section.bearing_deg - degPerBearing / 2 + 360) % 360
    const b2 = (section.bearing_deg + degPerBearing / 2) % 360
    // Correct midpoint respecting 0/360 wrap
    let bMid = section.bearing_deg

    for (let pi = 0; pi < section.points.length; pi++) {
      const pt = section.points[pi]
      const q = pt.signal_quality as SignalQuality
      const rgba = QUALITY_RGBA[q]
      if (rgba[3] === 0) continue

      const innerDist = pi === 0 ? 0 : section.points[pi - 1].distance_m
      const outerDist = pt.distance_m

      drawWedge(ctx, map, data.center, innerDist, outerDist, b1, bMid, b2, rgba, alpha)
    }
  }
}

function drawWedge(
  ctx: CanvasRenderingContext2D,
  map: ReturnType<typeof useMap>,
  center: { lat: number; lon: number },
  innerDist: number,
  outerDist: number,
  b1: number,
  bMid: number,
  b2: number,
  rgba: readonly [number, number, number, number],
  alpha: number,
) {
  // Collect polygon points: outer arc (b1→bMid→b2) then inner arc (b2→bMid→b1)
  const pts: [number, number][] = []

  for (const brng of [b1, bMid, b2]) {
    const [lat, lon] = destPoint(center.lat, center.lon, brng, outerDist)
    const px = map.latLngToContainerPoint([lat, lon])
    pts.push([px.x, px.y])
  }

  if (innerDist <= 1) {
    // Degenerate: triangle from center
    const cPx = map.latLngToContainerPoint([center.lat, center.lon])
    pts.push([cPx.x, cPx.y])
  } else {
    for (const brng of [b2, bMid, b1]) {
      const [lat, lon] = destPoint(center.lat, center.lon, brng, innerDist)
      const px = map.latLngToContainerPoint([lat, lon])
      pts.push([px.x, px.y])
    }
  }

  ctx.beginPath()
  ctx.moveTo(pts[0][0], pts[0][1])
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1])
  }
  ctx.closePath()
  ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${(rgba[3] / 255) * alpha})`
  ctx.fill()
}

function destPoint(lat: number, lon: number, bearingDeg: number, distM: number): [number, number] {
  const R = 6_371_000
  const d = distM / R
  const brng = (bearingDeg * Math.PI) / 180
  const phi1 = (lat * Math.PI) / 180
  const lam1 = (lon * Math.PI) / 180
  const phi2 = Math.asin(
    Math.sin(phi1) * Math.cos(d) + Math.cos(phi1) * Math.sin(d) * Math.cos(brng),
  )
  const lam2 =
    lam1 +
    Math.atan2(
      Math.sin(brng) * Math.sin(d) * Math.cos(phi1),
      Math.cos(d) - Math.sin(phi1) * Math.sin(phi2),
    )
  return [(phi2 * 180) / Math.PI, (lam2 * 180) / Math.PI]
}
