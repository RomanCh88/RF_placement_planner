import type { PointDetailData, Antenna, SignalQuality } from '../types'
import { QUALITY_ICONS, QUALITY_COLORS, QUALITY_LABELS } from '../utils/colors'
import { ANTENNA_TYPE_LABELS } from '../utils/rf'
import ElevationProfile from './ElevationProfile'

interface Props {
  detail: PointDetailData
  antenna: Antenna
  onClose: () => void
}

const LOS_ICONS = { clear: '✅', partial: '⚠️', blocked: '❌' }
const LOS_LABELS = { clear: 'Пряма видимість', partial: 'Часткова', blocked: 'Заблоковано' }

export default function PointDetailPanel({ detail, antenna, onClose }: Props) {
  const { los_analysis: los, reception_by_frequency: freqs } = detail
  const isDmr = antenna.signal_mode === 'dmr_encrypted'
  const mode = antenna.signal_mode

  // Best received power across all frequencies at 5 W
  const best5w = freqs.flatMap((f) => f.reception_table).find((r) => r.source_power_w === 5)
  const topQuality: SignalQuality = best5w?.quality ?? 'none'

  return (
    <div className="absolute right-0 top-0 h-full w-80 bg-gray-900 border-l border-gray-700 overflow-y-auto flex flex-col z-[1000]">
      <div className="flex items-center justify-between px-3 py-2 border-b border-gray-700 bg-gray-800">
        <span className="text-white font-semibold text-sm">Деталі прийому</span>
        <button onClick={onClose} className="text-gray-400 hover:text-white text-lg leading-none">&times;</button>
      </div>

      {/* DMR encrypted viability banner */}
      {isDmr && (
        <div className={`px-3 py-2 text-xs font-semibold border-b border-gray-700 flex items-center gap-2 ${
          topQuality === 'strong' ? 'bg-green-900/60 text-green-300' :
          topQuality === 'usable' ? 'bg-green-900/40 text-green-400' :
          topQuality === 'marginal' ? 'bg-yellow-900/50 text-yellow-300' :
          topQuality === 'weak' ? 'bg-red-900/50 text-red-300' :
          'bg-gray-800 text-gray-500'
        }`}>
          <span>{QUALITY_ICONS[topQuality]}</span>
          <span>{QUALITY_LABELS.dmr_encrypted[topQuality]}</span>
        </div>
      )}

      <div className="p-3 space-y-3 text-xs text-gray-300">

        {/* Position */}
        <div className="bg-gray-800 rounded p-2 space-y-1">
          <div className="text-gray-400 font-semibold uppercase tracking-wide text-[10px]">Координати</div>
          <div>{detail.target.lat.toFixed(5)}°N, {detail.target.lon.toFixed(5)}°E</div>
          <div>Дистанція: <span className="text-white">{detail.distance_km.toFixed(2)} км</span></div>
          <div>Напрямок: <span className="text-white">{detail.bearing_deg.toFixed(1)}°</span>
            {' '}(кут від осі: <span className="text-white">{detail.angle_from_boresight_deg.toFixed(1)}°</span>)
          </div>
          <div>Висота точки: <span className="text-white">{detail.target_elevation_m} м</span>
            {' '}/ антени: <span className="text-white">{detail.antenna_elevation_m} м</span>
          </div>
        </div>

        {/* LoS */}
        <div className="bg-gray-800 rounded p-2 space-y-1">
          <div className="text-gray-400 font-semibold uppercase tracking-wide text-[10px]">Видимість</div>
          <div>
            {LOS_ICONS[los.status]} {LOS_LABELS[los.status]}
          </div>
          {los.status !== 'clear' && (
            <>
              <div>Перешкода на <span className="text-white">{los.obstruction_distance_km} км</span>
                {' '}({los.obstruction_elevation_m} м)
              </div>
              <div>Зазор: <span className={los.worst_clearance_m < 0 ? 'text-red-400' : 'text-green-400'}>
                {los.worst_clearance_m > 0 ? '+' : ''}{los.worst_clearance_m} м
              </span></div>
            </>
          )}
          <div>Зона Френеля: <span className={los.fresnel_clearance_pct >= 60 ? 'text-green-400' : 'text-orange-400'}>
            {los.fresnel_clearance_pct}% вільна
          </span> (потрібно 60%)</div>
        </div>

        {/* Elevation profile */}
        <div className="bg-gray-800 rounded p-2">
          <div className="text-gray-400 font-semibold uppercase tracking-wide text-[10px] mb-1">Профіль висот</div>
          <ElevationProfile
            profile={detail.elevation_profile}
            obstructionDistanceKm={los.status !== 'clear' ? los.obstruction_distance_km : undefined}
          />
        </div>

        {/* Reception by frequency */}
        {freqs.map((freq) => (
          <div key={freq.frequency_mhz} className="bg-gray-800 rounded p-2 space-y-2">
            <div className="text-gray-400 font-semibold uppercase tracking-wide text-[10px]">
              {freq.frequency_mhz} МГц
            </div>
            <div className="grid grid-cols-2 gap-1 text-[10px] text-gray-400">
              <span>FSPL: {freq.fspl_db} дБ</span>
              <span>Рельєф: {freq.terrain_loss_db} дБ</span>
              <span>TX gain: {freq.tx_antenna_gain_dbi > 0 ? '+' : ''}{freq.tx_antenna_gain_dbi} дБі</span>
              <span>RX gain: {freq.antenna_gain_dbi > 0 ? '+' : ''}{freq.antenna_gain_dbi} дБі</span>
            </div>
            <table className="w-full text-[10px]">
              <thead>
                <tr className="text-gray-500 border-b border-gray-700">
                  <th className="text-left py-0.5">Джерело</th>
                  <th className="text-right py-0.5">Потужн.</th>
                  <th className="text-right py-0.5">Прийом</th>
                  <th className="text-right py-0.5">Якість</th>
                </tr>
              </thead>
              <tbody>
                {freq.reception_table.map((row) => (
                  <tr key={row.source_power_w} className="border-b border-gray-700/50">
                    <td className="py-0.5">{sourceName(row.source_power_w)}</td>
                    <td className="text-right">{row.source_power_w} Вт</td>
                    <td className="text-right text-white">{row.received_dbm} дБм</td>
                    <td className="text-right">{QUALITY_ICONS[row.quality]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}

        {/* Loss breakdown for last (highest) frequency */}
        {freqs.length > 0 && (() => {
          const f = freqs[freqs.length - 1]
          const row5w = f.reception_table.find((r) => r.source_power_w === 5)
          return (
            <div className="bg-gray-800 rounded p-2 space-y-1">
              <div className="text-gray-400 font-semibold uppercase tracking-wide text-[10px]">Бюджет лінку ({f.frequency_mhz} МГц, 5 Вт)</div>
              <div className="grid grid-cols-2 gap-x-2">
                <span className="text-gray-400">TX gain ({ANTENNA_TYPE_LABELS[antenna.tx_antenna_type]?.split(' ')[0]}):</span>
                <span className="text-right">{f.tx_antenna_gain_dbi > 0 ? '+' : ''}{f.tx_antenna_gain_dbi} дБі</span>
                <span className="text-gray-400">FSPL:</span><span className="text-right">-{f.fspl_db} дБ</span>
                <span className="text-gray-400">Рельєф:</span><span className="text-right">-{f.terrain_loss_db} дБ</span>
                <span className="text-gray-400">RX gain ({ANTENNA_TYPE_LABELS[antenna.type]?.split(' ')[0]}):</span>
                <span className="text-right">{f.antenna_gain_dbi > 0 ? '+' : ''}{f.antenna_gain_dbi} дБі</span>
                {row5w && (
                  <>
                    <span className="text-gray-400 border-t border-gray-700 pt-1">Прийом:</span>
                    <span className="text-right border-t border-gray-700 pt-1 text-white font-semibold">{row5w.received_dbm} дБм</span>
                  </>
                )}
              </div>
            </div>
          )
        })()}
      </div>
    </div>
  )
}

function sourceName(w: number): string {
  if (w <= 1) return 'SDR/сканер'
  if (w <= 5) return 'Рація'
  if (w <= 10) return 'Потужна рація'
  if (w <= 25) return 'Баз. станція'
  return 'Ретрансл.'
}
