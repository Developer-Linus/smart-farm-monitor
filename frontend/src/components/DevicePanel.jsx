import { useState } from 'react'
import { Cpu, Copy, Check, KeyRound } from 'lucide-react'
import { timeAgo } from '../lib/farmStatus'

// Shown when the account has no farm device yet, and right after a key is
// created or replaced (the key is only ever shown that once).
export function DeviceSetup({ newKey, onCreate, onDone, busy, error }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    try {
      await navigator.clipboard.writeText(newKey)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)   // clipboard blocked: the key is still selectable below
    }
  }

  if (!newKey) {
    return (
      <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 border-2 border-green-200">
        <div className="flex items-start gap-4">
          <Cpu size={40} className="text-green-700 shrink-0" />
          <div>
            <h1 className="text-2xl font-bold text-slate-800">Connect your farm device</h1>
            <p className="text-base text-slate-700 mt-2">
              Your dashboard shows readings from your own farm device: the box in your field that measures the soil,
              takes leaf photos and runs the water pump. To link it to your account, create a device key.
            </p>
            {error && <p className="text-sm text-red-700 mt-3">{error}</p>}
            <button
              onClick={onCreate}
              disabled={busy}
              className="mt-4 inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-green-700 text-white font-bold text-base hover:bg-green-800 disabled:opacity-50"
            >
              <KeyRound size={18} /> {busy ? 'Creating…' : 'Create device key'}
            </button>
          </div>
        </div>
      </section>
    )
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6 border-2 border-green-300">
      <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
        <KeyRound size={26} className="text-green-700" /> Your device key
      </h1>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <code className="flex-1 min-w-0 break-all select-all rounded-xl bg-slate-100 border border-slate-300 px-4 py-3 text-base font-mono text-slate-900">
          {newKey}
        </code>
        <button
          onClick={copy}
          className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl bg-slate-700 text-white font-semibold hover:bg-slate-800"
        >
          {copied ? <><Check size={16} /> Copied</> : <><Copy size={16} /> Copy</>}
        </button>
      </div>

      <div className="mt-4 rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-amber-900 text-sm">
        <strong>Copy it now.</strong> For your safety it is shown only this once. Keep it private:
        anyone with this key can send readings to your farm.
      </div>

      <h2 className="mt-5 font-semibold text-slate-800">Give this key to whoever sets up your farm device. They should:</h2>
      <ol className="mt-2 list-decimal pl-5 space-y-1 text-base text-slate-800">
        <li>Put it in <code className="font-mono text-sm">esp32/.env</code> as <code className="font-mono text-sm">DEVICE_KEY=</code> (start from <code className="font-mono text-sm">esp32/.env.example</code>).</li>
        <li>Run <code className="font-mono text-sm">python esp32/make_secrets.py</code>.</li>
        <li>Upload <code className="font-mono text-sm">smart_farm_esp32.ino</code> from the Arduino IDE. Readings appear here within a minute.</li>
      </ol>
      <p className="mt-3 text-sm text-slate-500">
        Testing without hardware? Add <code className="font-mono">DEVICE_KEY=</code> followed by this key to
        <code className="font-mono"> backend/.env</code> and run the simulator.
      </p>

      <button
        onClick={onDone}
        className="mt-5 px-5 py-3 rounded-xl bg-green-700 text-white font-bold hover:bg-green-800"
      >
        I have saved the key
      </button>
    </section>
  )
}

// Bottom-of-dashboard status for a linked device, with a way to replace a lost key.
export function DeviceSettings({ device, now, onReplace, busy }) {
  function replace() {
    const sure = window.confirm(
      'Replace the device key?\n\nYour farm device will stop sending data until the new key is put into it.'
    )
    if (sure) onReplace()
  }

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5">
      <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
        <Cpu size={22} className="text-slate-600" /> Farm device
      </h2>
      <p className="text-sm text-slate-600 mt-1">
        Linked to your account · key ends in <code className="font-mono">…{device.key_hint}</code> · last data{' '}
        {device.last_seen ? timeAgo(device.last_seen, now) : 'not received yet'}
      </p>
      <button
        onClick={replace}
        disabled={busy}
        className="mt-3 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-semibold hover:bg-slate-50 disabled:opacity-50"
      >
        {busy ? 'Replacing…' : 'Replace device key'}
      </button>
      <p className="text-xs text-slate-500 mt-2">Use this if the key was lost or shared by mistake. Your readings history is kept.</p>
    </section>
  )
}
