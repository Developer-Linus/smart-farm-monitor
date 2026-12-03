import { memo, useMemo } from 'react'
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from 'recharts'

function fmtTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

const SensorCharts = memo(function SensorCharts({ history }) {
  const data = useMemo(
    () => history.map(r => ({
      time: fmtTime(r.timestamp),
      temp: r.temperature,
      hum: r.humidity,
      soil: r.soil_moisture,
    })),
    [history]
  )

  if (!data.length) {
    return (
      <p className="text-sm text-slate-500 text-center py-8">No readings saved yet.</p>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} minTickGap={30} />
              <YAxis yAxisId="t" domain={['auto', 'auto']} tick={{ fontSize: 11 }} unit="°C" />
              <YAxis yAxisId="h" orientation="right" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <Tooltip />
              <Legend />
              <Line yAxisId="t" type="monotone" dataKey="temp" name="Temperature (°C)" stroke="#e53935" dot={false} strokeWidth={2} />
              <Line yAxisId="h" type="monotone" dataKey="hum" name="Air humidity (%)" stroke="#1e88e5" dot={false} strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="time" tick={{ fontSize: 11 }} minTickGap={30} />
              <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="soil" name="Soil moisture (%)" stroke="#43a047" dot={false} strokeWidth={2} fill="rgba(67,160,71,.1)" />
            </LineChart>
          </ResponsiveContainer>
        </div>
    </div>
  )
})

export default SensorCharts
