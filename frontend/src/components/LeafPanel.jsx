import { memo } from 'react'
import { Leaf, CheckCircle, AlertTriangle, MapPin } from 'lucide-react'
import { leafStatus, certaintyText } from '../lib/farmStatus'
import { TONE } from '../lib/tones'

const LeafPanel = memo(function LeafPanel({ leafResult, leafImageB64 }) {
  const leaf = leafStatus(leafResult)

  const scores = leafResult?.all_scores
    ? Object.entries(leafResult.all_scores).sort((a, b) => b[1] - a[1])
    : []

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
      <h2 className="text-lg font-semibold text-slate-800 mb-3 flex items-center gap-2">
        <Leaf size={22} className="text-green-600" /> Plant health
      </h2>
      <div className="flex flex-wrap gap-5 items-start">
        <div className="shrink-0">
          {leafImageB64 ? (
            <img
              src={`data:image/jpeg;base64,${leafImageB64}`}
              alt="Latest photo of a tomato leaf"
              className="w-40 h-40 object-cover rounded-xl border-2 border-green-200"
            />
          ) : (
            <div className="w-40 h-40 rounded-xl border-2 border-dashed border-green-200 bg-green-50 flex items-center justify-center">
              <Leaf size={40} className="text-green-300" />
            </div>
          )}
          <p className="text-xs text-slate-500 mt-1">Latest leaf photo</p>
        </div>

        <div className="flex-1 min-w-56">
          {!leaf ? (
            <p className="text-base text-slate-600">Waiting for a leaf photo from the camera…</p>
          ) : leaf.unavailable ? (
            <p className="text-base text-slate-600">The leaf check is not working right now.</p>
          ) : (
            <>
              <div className={`inline-flex items-center gap-2 rounded-xl border-2 px-4 py-2 ${TONE[leaf.tone].card}`}>
                {leaf.healthy
                  ? <CheckCircle size={22} className={TONE.good.icon} />
                  : <AlertTriangle size={22} className={TONE.bad.icon} />}
                <span className={`text-xl font-bold ${TONE[leaf.tone].text}`}>
                  {leaf.healthy ? 'Your plants look healthy' : leaf.name}
                </span>
              </div>
              {leaf.demo ? (
                <p className="mt-2 inline-block rounded-lg bg-amber-100 border border-amber-300 px-3 py-1 text-sm font-semibold text-amber-900">
                  Demo result: sample data, not a real check of your plants
                </p>
              ) : (
                <p className="text-sm text-slate-600 mt-2">{certaintyText(leafResult.confidence)}</p>
              )}

              {!leaf.healthy && (
                <div className="mt-3">
                  <h3 className="font-semibold text-slate-800 mb-1">What to do</h3>
                  <ol className="list-decimal pl-5 space-y-1 text-base text-slate-800">
                    {leaf.steps.map(step => <li key={step}>{step}</li>)}
                  </ol>
                  <a
                    href="#agrovets"
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-green-700 text-white px-4 py-2 font-semibold text-sm hover:bg-green-800"
                  >
                    <MapPin size={16} /> Find an agrovet to buy treatment
                  </a>
                </div>
              )}

              {scores.length > 0 && (
                <details className="mt-4 text-sm">
                  <summary className="cursor-pointer text-slate-500">Show detailed scores</summary>
                  <table className="w-full text-xs border-collapse mt-2">
                    <tbody>
                      {scores.map(([name, score]) => (
                        <tr key={name} className="border-b border-slate-100">
                          <td className="py-1 px-1">{name.replace(/_/g, ' ')}</td>
                          <td className="py-1 px-1 text-right">{score}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </details>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  )
})

export default LeafPanel
