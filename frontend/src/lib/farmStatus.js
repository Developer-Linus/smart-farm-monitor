// Turns raw sensor readings into plain-language messages for farmers.
// Thresholds must match backend/config.py.

export const SOIL_LOW  = 30   // % – auto watering starts below this
export const SOIL_HIGH = 60   // % – well watered at or above this
export const TEMP_HIGH = 35   // °C
export const HUM_LOW   = 40   // %

// The ESP32 sends readings every 5 s; after this long without one we say the device is offline.
const STALE_MS = 60 * 1000

// Tones map to colours in the UI.
// good = green, warn = amber, bad = red, idle = grey

export function soilStatus(s) {
  if (s == null) return null
  if (s < SOIL_LOW)  return { tone: 'bad',  word: 'Dry',          hint: 'Needs water' }
  if (s < SOIL_HIGH) return { tone: 'good', word: 'Okay',         hint: 'Enough water for now' }
  return                    { tone: 'good', word: 'Well watered', hint: 'No watering needed' }
}

export function tempStatus(t) {
  if (t == null) return null
  if (t > TEMP_HIGH) return { tone: 'bad', word: 'Too hot', hint: 'Plants may need extra water' }
  return                    { tone: 'good', word: 'Good',   hint: 'Normal temperature' }
}

export function airStatus(h) {
  if (h == null) return null
  if (h < HUM_LOW) return { tone: 'warn', word: 'Dry air', hint: 'Plants lose water faster' }
  return                  { tone: 'good', word: 'Good',    hint: 'Normal humidity' }
}

// ── Leaf diseases ─────────────────────────────────────────────────────────────
// Keys are the model labels (model/saved_model/labels.json), lower-cased with
// spaces, because the backend sends e.g. "Tomato leaf late blight".
const DISEASES = {
  'tomato early blight': {
    name: 'Early blight',
    steps: [
      'Remove the lower leaves that have brown spots.',
      'Spray a fungicide such as mancozeb or chlorothalonil.',
    ],
  },
  'tomato leaf late blight': {
    name: 'Late blight',
    urgent: true,
    steps: [
      'Act today. This disease spreads fast.',
      'Remove and destroy the sick plants.',
      'Spray a fungicide on the remaining plants.',
      'Leave more space between plants so air can move.',
    ],
  },
  'tomato leaf yellow curl virus': {
    name: 'Yellow leaf curl virus',
    steps: [
      'Control whiteflies. They spread this virus.',
      'Remove the sick plants.',
      'Next season, plant a variety that resists this virus.',
    ],
  },
  'tomato mold leaf': {
    name: 'Leaf mould',
    steps: [
      'Let more air in (open greenhouse sides if you have one).',
      'Spray a fungicide.',
      'Reduce dampness around the plants.',
    ],
  },
  'tomato septora leaf spot': {
    name: 'Septoria leaf spot',
    steps: [
      'Remove the spotted leaves.',
      'Spray a fungicide.',
      'Water the soil, not the leaves.',
    ],
  },
}

export function leafStatus(result) {
  if (!result) return null
  const key = String(result.disease || '').toLowerCase().replace(/_/g, ' ').trim()
  const demo = !!result.demo   // sample result from LEAF_DEMO_MODE, not the model
  if (result.healthy) return { tone: 'good', healthy: true, name: 'Healthy', steps: [], demo }
  const info = DISEASES[key]
  if (!info) return { tone: 'idle', unavailable: true }   // e.g. "Model not loaded"
  return { tone: 'bad', healthy: false, ...info, demo }
}

export function certaintyText(confidence) {
  if (confidence == null) return ''
  if (confidence >= 85) return 'We are quite sure about this.'
  if (confidence >= 60) return 'This is likely, but check the plant yourself.'
  return 'We are not sure. Please look at the plant closely.'
}

// ── Device connection ─────────────────────────────────────────────────────────
export function deviceState(online, lastUpdated, now) {
  if (!online) return 'server_offline'
  if (!lastUpdated) return 'waiting'
  if (now - new Date(lastUpdated).getTime() > STALE_MS) return 'device_offline'
  return 'live'
}

export function timeAgo(iso, now) {
  if (!iso) return 'never'
  const s = Math.max(0, Math.round((now - new Date(iso).getTime()) / 1000))
  if (s < 30) return 'just now'
  if (s < 90) return '1 minute ago'
  if (s < 3600) return `${Math.round(s / 60)} minutes ago`
  if (s < 5400) return '1 hour ago'
  if (s < 86400) return `${Math.round(s / 3600)} hours ago`
  return new Date(iso).toLocaleDateString()
}

// ── Headline ──────────────────────────────────────────────────────────────────
// Returns the single most important message plus any other things to check.
export function buildSummary({ device, soil, temp, hum, irrigationOn, irrigationAuto, leafResult }) {
  if (device === 'server_offline') {
    return { tone: 'idle', title: 'Cannot connect', text: 'Check your internet connection. We will keep trying.', extra: [] }
  }
  if (device === 'waiting') {
    return { tone: 'idle', title: 'Waiting for your farm device', text: 'Make sure the farm device is switched on and connected to Wi-Fi.', extra: [] }
  }

  const issues = []
  const leaf = leafStatus(leafResult)
  if (leaf && !leaf.healthy && !leaf.unavailable) {
    issues.push({
      tone: 'bad',
      title: `Disease found: ${leaf.name}${leaf.demo ? ' (demo)' : ''}`,
      text: 'Act soon to protect your other plants.',
      action: { href: '#plants', label: 'See what to do' },
    })
  }
  const s = soilStatus(soil)
  if (s?.tone === 'bad') {
    issues.push({
      tone: 'bad',
      title: 'Your crops need water',
      text: irrigationOn
        ? 'Watering is on now.'
        : irrigationAuto
          ? 'Automatic watering will start shortly.'
          : 'Turn on watering now.',
      action: { href: '#water', label: 'Go to watering' },
    })
  }
  if (tempStatus(temp)?.tone === 'bad') {
    issues.push({ tone: 'warn', title: 'It is very hot', text: 'Check your plants. They may need extra water.' })
  }
  if (airStatus(hum)?.tone === 'warn') {
    issues.push({ tone: 'warn', title: 'The air is dry', text: 'Plants lose water faster today.' })
  }

  const stale = device === 'device_offline'
    ? [{ tone: 'warn', title: 'Farm device is not sending data', text: 'Readings below may be old. Check the device power and Wi-Fi.' }]
    : []

  const all = [...stale, ...issues]
  if (!all.length) {
    return { tone: 'good', title: 'Everything looks good', text: 'Your soil and plants are fine. No action needed.', extra: [] }
  }
  const [first, ...rest] = all
  return { ...first, extra: rest }
}
