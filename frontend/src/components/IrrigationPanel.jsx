import { memo, useState } from 'react'
import { ShowerHead } from 'lucide-react'

const IrrigationPanel = memo(function IrrigationPanel({ irrigationOn, irrigationAuto, onToggle }) {
  const [busy, setBusy] = useState(false)

  async function send(payload) {
    setBusy(true)
    try { await onToggle(payload) } finally { setBusy(false) }
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
      <h2 className="text-lg font-semibold text-slate-800 mb-3 flex items-center gap-2">
        <ShowerHead size={22} className="text-blue-600" /> Watering
      </h2>

      <div className={`rounded-xl px-4 py-3 mb-4 text-lg font-semibold ${irrigationOn ? 'bg-blue-50 text-blue-800' : 'bg-slate-50 text-slate-700'}`}>
        {irrigationOn ? '💧 Watering is ON' : 'Watering is OFF'}
      </div>

      <div className="grid grid-cols-2 gap-3 mb-4">
        <button
          className="py-4 rounded-xl bg-blue-600 text-white font-bold text-base hover:bg-blue-700 disabled:opacity-50"
          onClick={() => send({ on: true, auto: false })}
          disabled={busy || irrigationOn}
        >
          Start watering
        </button>
        <button
          className="py-4 rounded-xl bg-slate-600 text-white font-bold text-base hover:bg-slate-700 disabled:opacity-50"
          onClick={() => send({ on: false, auto: false })}
          disabled={busy || !irrigationOn}
        >
          Stop watering
        </button>
      </div>

      <button
        role="switch"
        aria-checked={irrigationAuto}
        onClick={() => send({ auto: !irrigationAuto })}
        disabled={busy}
        className="w-full flex items-center gap-3 text-left rounded-xl border border-slate-200 px-4 py-3 hover:bg-slate-50 disabled:opacity-50"
      >
        <span className={`relative w-12 h-7 rounded-full shrink-0 transition-colors ${irrigationAuto ? 'bg-green-500' : 'bg-slate-300'}`}>
          <span className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow transition-all ${irrigationAuto ? 'left-6' : 'left-1'}`} />
        </span>
        <span>
          <span className="block font-semibold text-slate-800">
            Automatic watering is {irrigationAuto ? 'ON' : 'OFF'}
          </span>
          <span className="block text-sm text-slate-600">
            {irrigationAuto
              ? 'The system waters by itself when the soil gets dry.'
              : 'You control watering with the buttons above.'}
          </span>
        </span>
      </button>
    </section>
  )
})

export default IrrigationPanel
