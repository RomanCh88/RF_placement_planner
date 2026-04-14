import Map from './components/Map'

export default function App() {
  return (
    <div className="h-screen flex flex-col bg-gray-950 text-white overflow-hidden">
      {/* Header */}
      <header className="flex-shrink-0 px-4 py-2 bg-gray-900 border-b border-gray-700 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-lg">📡</span>
          <span className="font-bold text-white tracking-tight">RF Reception Planner</span>
          <span className="text-xs text-gray-500 ml-2">Інструмент планування позицій радіоприйому</span>
        </div>
        <div className="text-xs text-gray-500">SRTM 30m | OSM</div>
      </header>

      {/* Main */}
      <div className="flex-1 overflow-hidden">
        <Map />
      </div>
    </div>
  )
}
