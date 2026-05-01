import { useState } from 'react'
import type { AntennaType, CalculationParams, SignalMode } from '../types'
import { ANTENNA_TYPE_LABELS } from '../utils/rf'

const RX_ANTENNA_TYPES: AntennaType[] = [
  'log_periodic_100_500',
  'log_periodic_100_200',
  'log_periodic_200_500',
  'yagi_vhf',
  'dipole_omni',
  'avenger_dji_mavic',
]

const TX_ANTENNA_TYPES: AntennaType[] = [
  'dipole_omni',
  'log_periodic_100_500',
  'log_periodic_100_200',
  'log_periodic_200_500',
  'yagi_vhf',
  'avenger_dji_mavic',
]

// Suggested default frequency for each antenna type
const DEFAULT_FREQUENCY: Record<AntennaType, number> = {
  log_periodic_100_500: 300,
  log_periodic_100_200: 150,
  log_periodic_200_500: 350,
  yagi_vhf: 155,
  dipole_omni: 300,
  avenger_dji_mavic: 2400,
}

interface Props {
  lat: number
  lon: number
  initialAzimuth: number
  onConfirm: (params: {
    azimuth: number
    height: number
    type: AntennaType
    txAntennaType: AntennaType
    frequency: number
    calc: CalculationParams
  }) => void
  onCancel: () => void
}

export default function AntennaConfigPanel({ lat, lon, initialAzimuth, onConfirm, onCancel }: Props) {
  const [azimuth, setAzimuth] = useState(initialAzimuth)
  const [height, setHeight] = useState(3.0)
  const [type, setType] = useState<AntennaType>('log_periodic_100_500')
  const [txAntennaType, setTxAntennaType] = useState<AntennaType>('dipole_omni')
  const [frequency, setFrequency] = useState(300)
  const [signalMode, setSignalMode] = useState<SignalMode>('analog')
  const [radius, setRadius] = useState(20)
  const [resolution, setResolution] = useState(2)
  const [step, setStep] = useState(200)
  const [sourcePower, setSourcePower] = useState(5)

  function handleRxTypeChange(t: AntennaType) {
    setType(t)
    setFrequency(DEFAULT_FREQUENCY[t])
  }

  const handleConfirm = () => {
    onConfirm({
      azimuth,
      height,
      type,
      txAntennaType,
      frequency,
      calc: {
        radius_km: radius,
        resolution_deg: resolution,
        radial_step_m: step,
        source_power_w: sourcePower,
        source_height_m: 1.5,
        signal_mode: signalMode,
      },
    })
  }

  return (
    <div className="absolute inset-0 flex items-center justify-center z-[1000] bg-black/40">
      <div className="bg-gray-900 border border-gray-700 rounded-lg p-4 w-80 shadow-2xl text-sm text-gray-200">
        <div className="flex items-center justify-between mb-3">
          <span className="font-semibold text-white">Нова антена</span>
          <button onClick={onCancel} className="text-gray-400 hover:text-white text-lg leading-none">&times;</button>
        </div>

        <div className="space-y-0.5 text-xs text-gray-400 mb-4">
          <div>Позиція: {lat.toFixed(5)}°N, {lon.toFixed(5)}°E</div>
        </div>

        <div className="space-y-3">
          {/* Azimuth */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">Азимут: <span className="text-white font-mono">{azimuth}°</span></div>
            <input
              type="range" min={0} max={359} value={azimuth}
              onChange={(e) => setAzimuth(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
          </label>

          {/* RX Antenna type */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">RX антена (приймач)</div>
            <select
              value={type}
              onChange={(e) => handleRxTypeChange(e.target.value as AntennaType)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
            >
              {RX_ANTENNA_TYPES.map((t) => (
                <option key={t} value={t}>{ANTENNA_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </label>

          {/* TX Antenna type */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">TX антена (джерело)</div>
            <select
              value={txAntennaType}
              onChange={(e) => setTxAntennaType(e.target.value as AntennaType)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
            >
              {TX_ANTENNA_TYPES.map((t) => (
                <option key={t} value={t}>{ANTENNA_TYPE_LABELS[t]}</option>
              ))}
            </select>
          </label>

          {/* Row: frequency + height */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <div className="text-xs text-gray-400 mb-1">Частота (МГц)</div>
              <input
                type="number" min={10} max={6000} value={frequency}
                onChange={(e) => setFrequency(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
              />
            </label>
            <label className="block">
              <div className="text-xs text-gray-400 mb-1">Висота щогли (м)</div>
              <input
                type="number" min={0} max={50} step={0.5} value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
              />
            </label>
          </div>

          {/* Signal mode */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">Режим сигналу</div>
            <select
              value={signalMode}
              onChange={(e) => setSignalMode(e.target.value as SignalMode)}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
            >
              <option value="analog">Аналог / FM</option>
              <option value="dmr_encrypted">DMR шифрований</option>
            </select>
            {signalMode === 'dmr_encrypted' && (
              <div className="mt-1 text-[10px] text-yellow-400">
                DMR потребує на ~15 дБм сильнішого сигналу ніж аналог
              </div>
            )}
          </label>

          {/* Row: radius + step */}
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <div className="text-xs text-gray-400 mb-1">Радіус (км)</div>
              <input
                type="number" min={1} max={100} value={radius}
                onChange={(e) => setRadius(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
              />
            </label>
            <label className="block">
              <div className="text-xs text-gray-400 mb-1">Крок (м)</div>
              <select
                value={step}
                onChange={(e) => setStep(Number(e.target.value))}
                className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
              >
                <option value={100}>100 м (точно)</option>
                <option value={200}>200 м (норм)</option>
                <option value={500}>500 м (швидко)</option>
              </select>
            </label>
          </div>

          {/* Resolution */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">Кут між радіусами (°)</div>
            <select
              value={resolution}
              onChange={(e) => setResolution(Number(e.target.value))}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
            >
              <option value={1}>1° (360 радіусів)</option>
              <option value={2}>2° (180 радіусів)</option>
              <option value={5}>5° (72 радіуси)</option>
            </select>
          </label>

          {/* Source power */}
          <label className="block">
            <div className="text-xs text-gray-400 mb-1">Потужність джерела (Вт)</div>
            <select
              value={sourcePower}
              onChange={(e) => setSourcePower(Number(e.target.value))}
              className="w-full bg-gray-800 border border-gray-600 rounded px-2 py-1 text-white text-xs"
            >
              <option value={1}>1 Вт (слабка рація)</option>
              <option value={5}>5 Вт (рація)</option>
              <option value={10}>10 Вт</option>
              <option value={25}>25 Вт (базова станція)</option>
              <option value={50}>50 Вт (ретранслятор)</option>
            </select>
          </label>
        </div>

        <div className="flex gap-2 mt-4">
          <button
            onClick={onCancel}
            className="flex-1 py-1.5 rounded border border-gray-600 text-gray-300 hover:bg-gray-700 text-xs"
          >
            Скасувати
          </button>
          <button
            onClick={handleConfirm}
            className="flex-1 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold"
          >
            Розрахувати
          </button>
        </div>
      </div>
    </div>
  )
}
