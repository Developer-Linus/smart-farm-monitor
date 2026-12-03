import { memo } from 'react'
import { CheckCircle, AlertTriangle, WifiOff, ChevronRight } from 'lucide-react'
import { TONE } from '../lib/tones'

function ToneIcon({ tone, size }) {
  const cls = `${TONE[tone].icon} shrink-0`
  if (tone === 'good') return <CheckCircle size={size} className={cls} />
  if (tone === 'idle') return <WifiOff size={size} className={cls} />
  return <AlertTriangle size={size} className={cls} />
}

// The one message a farmer should read first, plus any other things to check.
const FarmSummary = memo(function FarmSummary({ summary }) {
  const t = TONE[summary.tone]
  return (
    <section className={`rounded-2xl border-2 p-5 ${t.card}`} aria-live="polite">
      <div className="flex items-start gap-4">
        <ToneIcon tone={summary.tone} size={44} />
        <div>
          <h1 className={`text-2xl font-bold leading-tight ${t.text}`}>{summary.title}</h1>
          <p className="text-base text-slate-700 mt-1">{summary.text}</p>
          {summary.action && (
            <a
              href={summary.action.href}
              className={`mt-3 inline-flex items-center gap-1 rounded-xl bg-white border-2 border-current px-4 py-2 font-bold text-base hover:bg-white/70 ${t.text}`}
            >
              {summary.action.label}
              <ChevronRight size={18} />
            </a>
          )}
        </div>
      </div>
      {summary.extra.length > 0 && (
        <ul className="mt-4 flex flex-col gap-2">
          {summary.extra.map(item => (
            <li key={item.title} className={`flex items-start gap-3 rounded-xl border bg-white/70 px-3 py-2 ${TONE[item.tone].card}`}>
              <ToneIcon tone={item.tone} size={20} />
              <span className="text-sm">
                <strong className={TONE[item.tone].text}>{item.title}.</strong> {item.text}
                {item.action && (
                  <>
                    {' '}
                    <a href={item.action.href} className={`font-bold underline underline-offset-2 ${TONE[item.tone].text}`}>
                      {item.action.label}
                    </a>
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
})

export default FarmSummary
