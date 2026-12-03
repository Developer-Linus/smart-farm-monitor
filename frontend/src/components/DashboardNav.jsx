import { memo } from 'react'

const DOT = {
  blue: 'bg-blue-500',
  red:  'bg-red-500',
}

// Phone: fixed tab bar at the bottom. Wider screens: tab row under the header.
// Each tab is a plain link to #tab, so the browser's Back button works.
const DashboardNav = memo(function DashboardNav({ tabs, active }) {
  return (
    <nav
      aria-label="Dashboard sections"
      className="fixed bottom-0 inset-x-0 z-[1000] bg-white border-t border-slate-200 shadow-[0_-2px_12px_rgba(0,0,0,0.06)]
                 md:sticky md:top-16 md:bottom-auto md:border-t-0 md:border-b md:shadow-none"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <ul className="max-w-5xl mx-auto grid grid-cols-5 md:flex md:gap-1 md:px-4">
        {tabs.map(({ id, label, Icon, dot, dotLabel }) => {
          const on = id === active
          return (
            <li key={id} className="md:flex-none">
              <a
                href={`#${id}`}
                aria-current={on ? 'page' : undefined}
                className={`relative flex flex-col items-center justify-center gap-0.5 h-16 text-xs font-bold
                            md:flex-row md:gap-2 md:h-12 md:px-4 md:text-sm md:border-b-4
                            ${on
                              ? 'text-green-800 md:border-green-700'
                              : 'text-slate-500 hover:text-slate-800 md:border-transparent'}`}
              >
                <span className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors md:w-auto md:h-auto
                                  ${on ? 'bg-green-100 md:bg-transparent' : ''}`}>
                  <Icon size={22} strokeWidth={on ? 2.5 : 2} />
                  {dot && (
                    <span className={`absolute top-0.5 right-3 md:-top-1 md:-right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-white ${DOT[dot]}`} />
                  )}
                </span>
                <span>{label}</span>
                {dot && <span className="sr-only">({dotLabel})</span>}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
})

export default DashboardNav
