import { memo } from 'react'
import { ChevronRight } from 'lucide-react'

const ACCENT = {
  green: { icon: 'bg-green-100 text-green-700', value: 'text-green-800' },
  blue:  { icon: 'bg-blue-100 text-blue-700',   value: 'text-blue-800' },
  red:   { icon: 'bg-red-100 text-red-700',     value: 'text-red-800' },
  amber: { icon: 'bg-amber-100 text-amber-700', value: 'text-amber-900' },
  slate: { icon: 'bg-slate-100 text-slate-600', value: 'text-slate-800' },
}

// A big tappable shortcut on the Farm tab that opens another section.
const QuickCard = memo(function QuickCard({ href, Icon, title, value, hint, accent = 'green', children }) {
  const a = ACCENT[accent]
  return (
    <a
      href={href}
      className="group bg-white rounded-2xl shadow-sm border border-slate-200 p-4 flex flex-col gap-3
                 hover:shadow-md hover:border-green-300 transition-all"
    >
      <div className="flex items-center gap-3">
        <span className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${a.icon}`}>
          <Icon size={22} />
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-semibold text-slate-600">{title}</span>
          <span className={`block text-lg font-extrabold leading-tight truncate ${a.value}`}>{value}</span>
        </span>
        <ChevronRight size={20} className="text-slate-400 group-hover:text-green-700 group-hover:translate-x-0.5 transition-transform shrink-0" />
      </div>
      {children}
      {hint && <span className="text-sm text-slate-600">{hint}</span>}
    </a>
  )
})

export default QuickCard
