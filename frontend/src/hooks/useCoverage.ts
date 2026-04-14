import { useState, useCallback } from 'react'
import { fetchCoverage } from '../api/client'
import type { Antenna, CoverageData, CalculationParams } from '../types'

interface CoverageState {
  data: CoverageData | null
  loading: boolean
  error: string | null
}

export function useCoverage() {
  const [coverageMap, setCoverageMap] = useState<Record<string, CoverageState>>({})

  const requestCoverage = useCallback(
    async (antenna: Antenna, calc: CalculationParams) => {
      setCoverageMap((prev) => ({
        ...prev,
        [antenna.id]: { data: null, loading: true, error: null },
      }))
      try {
        const data = await fetchCoverage(antenna, calc)
        setCoverageMap((prev) => ({
          ...prev,
          [antenna.id]: { data, loading: false, error: null },
        }))
      } catch (e) {
        setCoverageMap((prev) => ({
          ...prev,
          [antenna.id]: {
            data: null,
            loading: false,
            error: e instanceof Error ? e.message : String(e),
          },
        }))
      }
    },
    [],
  )

  const clearCoverage = useCallback((antennaId: string) => {
    setCoverageMap((prev) => {
      const next = { ...prev }
      delete next[antennaId]
      return next
    })
  }, [])

  return { coverageMap, requestCoverage, clearCoverage }
}
