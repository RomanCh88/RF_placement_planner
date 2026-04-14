import type { Antenna } from '../types'
import { ANTENNA_TYPE_LABELS } from '../utils/rf'

interface Props {
  antennas: Antenna[]
  onToggleVisible: (id: string) => void
  onEdit: (id: string) => void
  onDelete: (id: string) => void
  onAdd: () => void
  showCombined: boolean
  onToggleCombined: () => void
}

export default function AntennaList({
  antennas,
  onToggleVisible,
  onEdit,
  onDelete,
  onAdd,
  showCombined,
  onToggleCombined,
}: Props) {
  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2 border-b border-gray-700 flex items-center justify-between">
        <span className="text-white text-sm font-semibold">
          Антени {antennas.length > 0 && <span className="text-gray-400">({antennas.length})</span>}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto">
        {antennas.length === 0 && (
          <div className="px-3 py-4 text-xs text-gray-500 text-center">
            Натисніть на карту і потягніть для встановлення антени
          </div>
        )}
        {antennas.map((ant) => (
          <div key={ant.id} className="px-3 py-2 border-b border-gray-800 hover:bg-gray-800/50">
            <div className="flex items-center gap-1 mb-1">
              <div
                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                style={{ background: ant.color }}
              />
              <span className="text-white text-xs font-medium flex-1 truncate">{ant.label}</span>
              <span className="text-gray-400 text-[10px]">Az:{ant.azimuth_deg}°</span>
            </div>
            <div className="text-[10px] text-gray-500 mb-1.5">
              {ant.lat.toFixed(4)}°N {ant.lon.toFixed(4)}°E
            </div>
            <div className="text-[10px] text-gray-400 mb-1.5">
              {ANTENNA_TYPE_LABELS[ant.type]}, h={ant.height_m}м, {ant.frequency_mhz}МГц
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => onToggleVisible(ant.id)}
                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  ant.visible
                    ? 'border-blue-600 text-blue-400'
                    : 'border-gray-600 text-gray-500'
                }`}
                title="Показати/сховати"
              >
                {ant.visible ? '👁' : '🙈'}
              </button>
              <button
                onClick={() => onEdit(ant.id)}
                className="text-[10px] px-1.5 py-0.5 rounded border border-gray-600 text-gray-400 hover:text-white"
                title="Редагувати"
              >
                ⚙
              </button>
              <button
                onClick={() => onDelete(ant.id)}
                className="text-[10px] px-1.5 py-0.5 rounded border border-gray-600 text-gray-400 hover:text-red-400"
                title="Видалити"
              >
                🗑
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="px-3 py-2 border-t border-gray-700 space-y-2">
        {antennas.length > 1 && (
          <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
            <input
              type="checkbox"
              checked={showCombined}
              onChange={onToggleCombined}
              className="accent-blue-500"
            />
            Комбіноване покриття
          </label>
        )}
        <button
          onClick={onAdd}
          className="w-full py-1.5 rounded border border-dashed border-gray-600 text-gray-400 hover:text-white hover:border-gray-400 text-xs"
        >
          + Додати антену (клік на карту)
        </button>
      </div>

      {/* Legend */}
      <div className="px-3 py-2 border-t border-gray-700 space-y-1">
        <div className="text-[10px] text-gray-500 uppercase tracking-wide mb-1">Легенда</div>
        {([
          ['#22c55e', 'Впевнений > -80 дБм'],
          ['#eab308', 'Робочий -80…-95 дБм'],
          ['#f97316', 'На межі -95…-105 дБм'],
          ['#ef4444', 'Слабкий -105…-115 дБм'],
          ['#4b5563', 'Глухо < -115 дБм'],
        ] as [string, string][]).map(([color, label]) => (
          <div key={label} className="flex items-center gap-1.5 text-[10px] text-gray-400">
            <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: color }} />
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}
