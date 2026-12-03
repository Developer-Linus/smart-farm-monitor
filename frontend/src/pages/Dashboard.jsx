import { lazy, Suspense, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Thermometer, Wind, Sprout, LogOut, Home, House, ShowerHead, Leaf, MapPin,
  LayoutGrid, LineChart, UserRound, ExternalLink,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useFarmData } from '../hooks/useFarmData'
import FarmSummary from '../components/FarmSummary'
import StatusTile from '../components/StatusTile'
import IrrigationPanel from '../components/IrrigationPanel'
import DashboardNav from '../components/DashboardNav'
import QuickCard from '../components/QuickCard'
import Sparkline from '../components/Sparkline'
import { DeviceSetup, DeviceSettings } from '../components/DevicePanel'
import {
  soilStatus, tempStatus, airStatus, leafStatus, deviceState, timeAgo, buildSummary, SOIL_LOW,
} from '../lib/farmStatus'

// Lazy-load heavy components to keep initial bundle small
const SensorCharts = lazy(() => import('../components/SensorCharts'))
const LeafPanel = lazy(() => import('../components/LeafPanel'))
const AgrovetFinder = lazy(() => import('../components/AgrovetFinder'))

const TABS = ['farm', 'water', 'plants', 'agrovets', 'more']

const loadingBox = text => (
  <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 text-sm text-slate-500">{text}</div>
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

function tabFromHash() {
  const h = window.location.hash.slice(1)
  return TABS.includes(h) ? h : 'farm'
}

// The open section lives in the URL hash (#water, #plants…), so links and the
// phone's Back button move between sections. Sections opened once stay mounted,
// so the map keeps its search results when you switch away and back.
function useTabs() {
  const [tab, setTab] = useState(tabFromHash)
  const [visited, setVisited] = useState(() => new Set([tabFromHash()]))
  useEffect(() => {
    function onHash() {
      const next = tabFromHash()
      setTab(next)
      setVisited(v => (v.has(next) ? v : new Set(v).add(next)))
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])
  return [tab, visited]
}

function greeting(now) {
  const h = new Date(now).getHours()
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
}

function SectionTitle({ children, sub }) {
  return (
    <div>
      <h1 className="text-2xl font-extrabold text-slate-800">{children}</h1>
      {sub && <p className="text-base text-slate-600 mt-0.5">{sub}</p>}
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, setUser } = useAuth()
  const { status, history, online, toggleIrrigation } = useFarmData()
  const now = useNow()
  const [tab, visited] = useTabs()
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
  const leaf = leafStatus(leaf_result)
  const diseased = leaf && !leaf.healthy && !leaf.unavailable
  const soilTrend = history.slice(-40).map(r => r.soil_moisture)
  const firstName = (user?.name || '').trim().split(/\s+/)[0]

  const tabs = [
    { id: 'farm',     label: 'Farm',     Icon: House },
    { id: 'water',    label: 'Water',    Icon: ShowerHead, dot: irrigation_on ? 'blue' : null, dotLabel: 'watering is on' },
    { id: 'plants',   label: 'Plants',   Icon: Leaf,       dot: diseased ? 'red' : null,       dotLabel: 'disease found' },
    { id: 'agrovets', label: 'Agrovets', Icon: MapPin },
    { id: 'more',     label: 'More',     Icon: LayoutGrid },
  ]

  // Only the sections opened so far are mounted; the rest are hidden.
  const panel = (id, children) => visited.has(id) && (
    <section hidden={tab !== id} aria-label={tabs.find(t => t.id === id).label} className="flex flex-col gap-5">
      {children}
    </section>
  )

  return (
    <div className="min-h-screen bg-[#f4f8f2] flex flex-col" style={{ fontFamily: "'Nunito', system-ui, sans-serif" }}>
      <header className="bg-white border-b-4 border-green-700 px-3 sm:px-6 h-16 flex items-center gap-2 sm:gap-3 sticky top-0 z-[1000]">
        <a href="#farm" className="flex-1 min-w-0" aria-label="Digicare Smart Farming, go to Farm">
          <img src="/logo/digicare-horizontal-color.svg" alt="" className="h-8 sm:h-10 w-auto" />
        </a>
        <span className="text-xs sm:text-sm font-semibold text-slate-600 flex items-center gap-1.5 shrink-0 bg-slate-50 border border-slate-200 rounded-full px-3 py-1.5">
          <span className={`w-2.5 h-2.5 rounded-full ${device === 'live' ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
          {noDevice ? 'No device linked'
            : device === 'live' || device === 'device_offline'
              ? `Updated ${timeAgo(last_updated, now)}`
              : device === 'waiting' ? 'Waiting for device' : 'Offline'}
        </span>
        <button
          onClick={logout}
          title="Sign out"
          aria-label="Sign out"
          className="hidden md:flex items-center gap-1.5 text-sm text-green-800 bg-green-50 hover:bg-green-100 px-3 py-2 rounded-lg font-bold shrink-0"
        >
          <LogOut size={16} /> Sign out
        </button>
      </header>

      {!noDevice && <DashboardNav tabs={tabs} active={tab} />}

      <main className={`flex-1 max-w-5xl w-full mx-auto px-4 py-5 flex flex-col gap-5 ${noDevice ? '' : 'pb-28 md:pb-8'}`}>
        {(noDevice || newKey) && (
          <DeviceSetup
            newKey={newKey}
            onCreate={createKey}
            onDone={() => setNewKey(null)}
            busy={keyBusy}
            error={keyError}
          />
        )}

        {noDevice ? (
          <Suspense fallback={loadingBox('Loading map…')}>
            <AgrovetFinder />
          </Suspense>
        ) : (
          <>
            {panel('farm', <>
              <div>
                <p className="text-2xl font-extrabold text-slate-800">
                  {greeting(now)}{firstName ? `, ${firstName}` : ''}
                </p>
                <p className="text-base text-slate-600">
                  {new Date(now).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}
                </p>
              </div>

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

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <QuickCard
                  href="#water" Icon={ShowerHead} title="Watering"
                  value={irrigation_on ? 'ON now' : 'OFF'}
                  accent={irrigation_on ? 'blue' : 'slate'}
                  hint={irrigation_auto ? 'Automatic: waters when soil is dry' : 'Manual: you control the pump'}
                />
                <QuickCard
                  href="#plants" Icon={Leaf} title="Plant health"
                  value={!leaf ? 'No photo yet' : leaf.unavailable ? 'Check not working' : leaf.healthy ? 'Healthy' : leaf.name}
                  accent={!leaf || leaf.unavailable ? 'slate' : leaf.healthy ? 'green' : 'red'}
                  hint={diseased ? 'See what to do' : leaf_image_b64 ? 'Latest leaf photo checked' : 'Waiting for the camera'}
                />
                <QuickCard
                  href="#agrovets" Icon={MapPin} title="Agrovets"
                  value="Find shops"
                  hint="Seeds, fertiliser and plant medicine near you"
                />
                <QuickCard href="#more" Icon={LineChart} title="Soil moisture" value={soil != null ? `${soil.toFixed(0)}% now` : 'No data'} accent="green">
                  <Sparkline values={soilTrend} threshold={SOIL_LOW} height={40} label="Soil moisture trend" />
                </QuickCard>
              </div>
            </>)}

            {panel('water', <>
              <IrrigationPanel
                irrigationOn={irrigation_on}
                irrigationAuto={irrigation_auto}
                onToggle={toggleIrrigation}
              />
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-bold text-slate-800">Soil moisture</h2>
                  <span className="text-2xl font-extrabold text-green-800">{soil != null ? `${soil.toFixed(0)}%` : '—'}</span>
                </div>
                <div className="mt-3">
                  <Sparkline values={soilTrend} threshold={SOIL_LOW} height={120} label="Soil moisture over recent readings" />
                </div>
                <p className="mt-2 text-sm text-slate-600 flex items-center gap-2">
                  <span className="inline-block w-6 border-t-2 border-dashed border-red-600" />
                  Automatic watering starts when the soil drops below {SOIL_LOW}%.
                </p>
              </div>
            </>)}

            {panel('plants', <>
              <Suspense fallback={loadingBox('Loading plant health…')}>
                <LeafPanel leafResult={leaf_result} leafImageB64={leaf_image_b64} />
              </Suspense>
            </>)}

            {panel('agrovets', <>
              <Suspense fallback={loadingBox('Loading map…')}>
                <AgrovetFinder active={tab === 'agrovets'} />
              </Suspense>
            </>)}

            {panel('more', <>
              <SectionTitle>More</SectionTitle>
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <LineChart size={22} className="text-green-700" /> History
                </h2>
                <p className="text-sm text-slate-600 mb-3">Soil, temperature and air over your last {history.length || 0} readings.</p>
                <Suspense fallback={loadingBox('Loading charts…')}>
                  <SensorCharts history={history} />
                </Suspense>
              </div>

              {farmDevice && (
                <DeviceSettings device={farmDevice} now={now} onReplace={createKey} busy={keyBusy} />
              )}

              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
                <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                  <UserRound size={22} className="text-slate-600" /> Account
                </h2>
                {user?.name && <p className="text-sm text-slate-600 mt-1">Signed in as {user.name}</p>}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    onClick={logout}
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-slate-700 text-white font-bold hover:bg-slate-800"
                  >
                    <LogOut size={18} /> Sign out
                  </button>
                  <a
                    href="/"
                    className="inline-flex items-center gap-2 px-4 py-3 rounded-xl border border-slate-300 text-slate-700 font-bold hover:bg-slate-50"
                  >
                    <Home size={18} /> About Digicare <ExternalLink size={14} />
                  </a>
                </div>
              </div>
            </>)}
          </>
        )}
      </main>

      <footer className={`text-center py-3 text-xs text-slate-500 ${noDevice ? '' : 'hidden md:block'}`}>
        Digicare Smart Farming &copy; {new Date().getFullYear()}
      </footer>
    </div>
  )
}
