import { useState, useCallback } from 'react'
import { fetchPointDetail } from '../api/client'
import type { Antenna, PointDetailData } from '../types'

export function usePointDetail() {
  const [detail, setDetail] = useState<PointDetailData | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const requestDetail = useCallback(
    async (antenna: Antenna, targetLat: number, targetLon: number) => {
      setLoading(true)
      setError(null)
      try {
        const data = await fetchPointDetail(antenna, targetLat, targetLon, [150, 300, 450])
        setDetail(data)
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e))
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  const clearDetail = useCallback(() => {
    setDetail(null)
    setError(null)
  }, [])

  return { detail, loading, error, requestDetail, clearDetail }
}
