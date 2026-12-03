import { memo } from 'react'

// Small trend line for 0–100 % values, with an optional dashed threshold.
const Sparkline = memo(function Sparkline({ values, threshold, height = 48, color = '#16a34a', label }) {
  const pts = values.filter(v => v != null)
  if (pts.length < 2) {
    return <div className="text-sm text-slate-500" style={{ height }}>Not enough readings yet</div>
  }
  const step = 100 / (pts.length - 1)
  const y = v => 100 - Math.max(0, Math.min(100, v))
  const line = pts.map((v, i) => `${(i * step).toFixed(2)},${y(v).toFixed(2)}`).join(' ')
  const area = `0,100 ${line} 100,100`

  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      width="100%"
      height={height}
      role="img"
      aria-label={label}
      className="block overflow-visible"
    >
      <polygon points={area} fill={color} fillOpacity="0.12" />
      {threshold != null && (
        <line
          x1="0" x2="100" y1={y(threshold)} y2={y(threshold)}
          stroke="#dc2626" strokeWidth="1.5" strokeDasharray="4 3"
          vectorEffect="non-scaling-stroke"
        />
      )}
      <polyline
        points={line} fill="none" stroke={color} strokeWidth="2.5"
        strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
})

export default Sparkline
