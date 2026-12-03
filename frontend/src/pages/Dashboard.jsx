import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Thermometer, Wind, Sprout, LogOut, Home, ChevronDown } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarmData } from '../hooks/useFarmData'
import FarmSummary from '../components/FarmSummary'
import StatusTile from '../components/StatusTile'
import IrrigationPanel from '../components/IrrigationPanel'
import { DeviceSetup, DeviceSettings } from '../components/DevicePanel'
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
  const [newKey, setNewKey] = useState(null)       // shown once, right after creating/replacing
  const [keyBusy, setKeyBusy] = useState(false)
  const [keyError, setKeyError] = useState('')

  async function createKey() {
    setKeyBusy(true)
    setKeyError('')
    try {
      const res = await fetch('/api/device', { method: 'POST' })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const data = await res.json()
      setNewKey(data.device_key)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch {
      setKeyError('Could not create a key. Check your connection and try again.')
    } finally {
      setKeyBusy(false)
    }
  }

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

  // status.device: undefined until the first poll, null when no device is linked.
  const farmDevice = status.device
  const noDevice = online && farmDevice === null
  const device = deviceState(online, last_updated, now)
  const hasReadings = device === 'live' || device === 'device_offline'
  const summary = buildSummary({
    device, soil, temp, hum,
    irrigationOn: irrigation_on, irrigationAuto: irrigation_auto, leafResult: leaf_result,
  })

  return (
    <div className="min-h-screen bg-green-50 flex flex-col">
      <header className="bg-white border-b-4 border-green-700 px-3 sm:px-6 h-16 flex items-center gap-2 sm:gap-3 shadow-sm sticky top-0 z-[1000]">
        <div className="flex-1 min-w-0">
          <img
            src="/logo/digicare-horizontal-color.svg"
            alt="Digicare Smart Farming"
            className="h-8 sm:h-10 w-auto"
          />
        </div>
        <span className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5 shrink-0">
          <span className={`w-2.5 h-2.5 rounded-full ${device === 'live' ? 'bg-green-500' : 'bg-red-500'}`} />
          {noDevice ? 'No device linked'
            : device === 'live' || device === 'device_offline'
              ? `Updated ${timeAgo(last_updated, now)}`
              : device === 'waiting' ? 'Waiting for device' : 'Offline'}
        </span>
        <a
          href="/"
          title="Home"
          className="flex items-center gap-1.5 text-sm text-green-800 bg-green-50 hover:bg-green-100 px-2.5 py-2 rounded-lg font-medium shrink-0"
        >
          <Home size={16} />
          <span className="hidden sm:inline">Home</span>
        </a>
        <button
          onClick={logout}
          title="Sign out"
          className="flex items-center gap-1.5 text-sm text-green-800 bg-green-50 hover:bg-green-100 px-2.5 py-2 rounded-lg font-medium shrink-0"
        >
          <LogOut size={16} />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 py-5 flex flex-col gap-5">
        {(noDevice || newKey) && (
          <DeviceSetup
            newKey={newKey}
            onCreate={createKey}
            onDone={() => setNewKey(null)}
            busy={keyBusy}
            error={keyError}
          />
        )}

        {!noDevice && <FarmSummary summary={summary} />}

        {!noDevice && hasReadings && (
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

        {!noDevice && (
          <IrrigationPanel
            irrigationOn={irrigation_on}
            irrigationAuto={irrigation_auto}
            onToggle={toggleIrrigation}
          />
        )}

        {!noDevice && (
          <Suspense fallback={loadingBox('Loading plant health…')}>
            <LeafPanel leafResult={leaf_result} leafImageB64={leaf_image_b64} />
          </Suspense>
        )}

        <div id="agrovets" className="scroll-mt-24">
          <Suspense fallback={loadingBox('Loading map…')}>
            <AgrovetFinder />
          </Suspense>
        </div>

        {!noDevice && <section className="bg-white rounded-2xl shadow">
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
        </section>}

        {farmDevice && (
          <DeviceSettings device={farmDevice} now={now} onReplace={createKey} busy={keyBusy} />
        )}
      </main>

      <footer className="text-center py-3 text-xs text-slate-500 bg-white border-t border-slate-100">
        Digicare Smart Farming &copy; {new Date().getFullYear()}
      </footer>
    </div>
  )
}
