import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Thermometer, Wind, Sprout, Leaf, LogOut, Home, ChevronDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarmData } from '../hooks/useFarmData'
import FarmSummary from '../components/FarmSummary'
import StatusTile from '../components/StatusTile'
import IrrigationPanel from '../components/IrrigationPanel'
import {
  soilStatus, tempStatus, airStatus, deviceState, timeAgo, buildSummary,
} from '../lib/farmStatus'

// Lazy-load heavy components to keep initial bundle small
const SensorCharts = lazy(() => import('../components/SensorCharts'))
const LeafPanel = lazy(() => import('../components/LeafPanel'))
const AgrovetFinder = lazy(() => import('../components/AgrovetFinder'))

const loadingBox = text => (
  <div className="bg-white rounded-2xl shadow p-5 text-sm text-slate-500">{text}</div>
)

// Current time, refreshed every few seconds, for "updated 2 minutes ago".
function useNow(intervalMs = 5000) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs)
    return () => clearInterval(id)
  }, [intervalMs])
  return now
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { setUser } = useAuth()
  const { status, history, online, toggleIrrigation } = useFarmData()
  const now = useNow()
  const [showHistory, setShowHistory] = useState(false)

  async function logout() {
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      setUser(null)                  // clear context so ProtectedRoute blocks immediately
      navigate('/', { replace: true })
    }
  }

  const { temperature: temp, humidity: hum, soil_moisture: soil,
          irrigation_on, irrigation_auto, last_updated, leaf_result, leaf_image_b64 } = status

  const device = deviceState(online, last_updated, now)
  const hasReadings = device === 'live' || device === 'device_offline'
  const summary = buildSummary({
    device, soil, temp, hum,
    irrigationOn: irrigation_on, irrigationAuto: irrigation_auto, leafResult: leaf_result,
  })

  return (
    <div className="min-h-screen bg-green-50 flex flex-col">
      <header className="bg-green-700 text-white px-4 sm:px-6 h-14 flex items-center gap-3 shadow sticky top-0 z-[1000]">
        <Leaf size={22} className="shrink-0" />
        <span className="font-bold text-lg flex-1 truncate">My Farm</span>
        <span className="text-xs sm:text-sm opacity-90 flex items-center gap-1.5">
          <span className={`w-2.5 h-2.5 rounded-full ${device === 'live' ? 'bg-green-300' : 'bg-red-300'}`} />
          {device === 'live' || device === 'device_offline'
            ? `Updated ${timeAgo(last_updated, now)}`
            : device === 'waiting' ? 'Waiting for device' : 'Offline'}
        </span>
        <a
          href="/"
          title="Home"
          className="flex items-center gap-1.5 text-sm bg-white/20 hover:bg-white/30 px-2.5 py-1.5 rounded-lg font-medium"
        >
          <Home size={16} />
          <span className="hidden sm:inline">Home</span>
        </a>
        <button
          onClick={logout}
          title="Sign out"
          className="flex items-center gap-1.5 text-sm bg-white/20 hover:bg-white/30 px-2.5 py-1.5 rounded-lg font-medium"
        >
          <LogOut size={16} />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 flex flex-col gap-5">
        <FarmSummary summary={summary} />

        {hasReadings && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <StatusTile
              icon={<Sprout size={32} />} label="Soil"
              status={soilStatus(soil)}
              reading={soil != null ? `${soil.toFixed(0)}% moisture` : null}
            />
            <StatusTile
              icon={<Thermometer size={32} />} label="Temperature"
              status={tempStatus(temp)}
              reading={temp != null ? `${temp.toFixed(0)}°C` : null}
            />
            <StatusTile
              icon={<Wind size={32} />} label="Air"
              status={airStatus(hum)}
              reading={hum != null ? `${hum.toFixed(0)}% humidity` : null}
            />
          </div>
        )}

        <IrrigationPanel
          irrigationOn={irrigation_on}
          irrigationAuto={irrigation_auto}
          onToggle={toggleIrrigation}
        />

        <Suspense fallback={loadingBox('Loading plant health…')}>
          <LeafPanel leafResult={leaf_result} leafImageB64={leaf_image_b64} />
        </Suspense>

        <div id="agrovets" className="scroll-mt-20">
          <Suspense fallback={loadingBox('Loading map…')}>
            <AgrovetFinder />
          </Suspense>
        </div>

        <section className="bg-white rounded-2xl shadow">
          <button
            onClick={() => setShowHistory(v => !v)}
            aria-expanded={showHistory}
            className="w-full flex items-center justify-between px-5 py-4 text-left"
          >
            <span>
              <span className="block text-lg font-semibold text-slate-800">History</span>
              <span className="block text-sm text-slate-600">Charts of soil, temperature and air over time</span>
            </span>
            <ChevronDown size={22} className={`text-slate-500 transition-transform ${showHistory ? 'rotate-180' : ''}`} />
          </button>
          {showHistory && (
            <div className="px-2 pb-4">
              <Suspense fallback={loadingBox('Loading charts…')}>
                <SensorCharts history={history} />
              </Suspense>
            </div>
          )}
        </section>
      </main>

      <footer className="text-center py-3 text-xs text-slate-500 bg-white border-t border-slate-100">
        Smart Farm Monitor &copy; {new Date().getFullYear()}
      </footer>
    </div>
  )
}
