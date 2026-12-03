import { memo } from 'react'
import { TONE } from '../lib/tones'

// Shows a reading in words first ("Dry"), with the number in small print.
const StatusTile = memo(function StatusTile({ icon, label, status, reading }) {
  const t = TONE[status?.tone ?? 'idle']
  return (
    <div className={`rounded-2xl border-2 p-4 flex items-center gap-3 sm:flex-col sm:text-center ${t.card}`}>
      <div className={t.icon}>{icon}</div>
      <div className="flex-1 sm:flex-none">
        <div className="text-sm text-slate-600">{label}</div>
        <div className={`text-2xl font-bold leading-tight ${t.text}`}>{status ? status.word : '—'}</div>
        <div className="text-sm text-slate-600">{status ? status.hint : 'No reading yet'}</div>
      </div>
      {reading && <div className="text-sm text-slate-500 shrink-0 sm:mt-1">{reading}</div>}
    </div>
  )
})

export default StatusTile
