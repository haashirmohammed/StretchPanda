import { useEffect, useRef, useState } from 'react'
import PandaLogo from './PandaLogo'

const SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0'
const CHARACTERISTIC_UUID = 'abcdef01-1234-5678-1234-56789abcdef0'

// How long to wait for a notification before reading the value directly
const NOTIFY_TIMEOUT_MS = 2000
const POLL_INTERVAL_MS = 200

// Set to true to show the debug log box under the buttons
const SHOW_LOG = false

type Status = 'disconnected' | 'connecting' | 'connected'

// Everything belonging to one connection. Held in a ref so the characteristic
// is not garbage collected once connectToBand returns.
type Session = {
  active: boolean
  polling: boolean
  device: any
  characteristic: any
  onValue: (event: any) => void
  onDisconnect: () => void
  notifyTimer?: number
}

function errorText(err: unknown) {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err)
}

// Shared by every button. Size, colour and shadow are set on each one.
const BUTTON_BASE =
  'cursor-pointer border-2 border-ink font-bold transition active:shadow-none disabled:cursor-default'

function formatForce(value: number | null) {
  return value === null ? '--' : value.toFixed(1)
}

function LogLines({ lines }: { lines: string[] }) {
  return lines.map((line, i) => <p key={i}>{line}</p>)
}

export default function App() {
  const [status, setStatus] = useState<Status>('disconnected')
  const [force, setForce] = useState<number | null>(null)
  const [peak, setPeak] = useState<number | null>(null)
  const [error, setError] = useState('')
  // Steps and raw values are kept apart so fast readings don't push steps out
  const [steps, setSteps] = useState<string[]>([])
  const [rawValues, setRawValues] = useState<string[]>([])
  const sessionRef = useRef<Session | null>(null)

  // Disconnect if the app is closed
  useEffect(() => () => endSession(sessionRef.current), [])

  function logStep(text: string) {
    const line = `${new Date().toLocaleTimeString()} ${text}`
    setSteps((lines) => [...lines, line].slice(-30))
  }

  // Safe to call more than once. Does not rely on the browser sending a
  // disconnect event.
  function endSession(session: Session | null) {
    if (!session?.active) return
    session.active = false
    window.clearTimeout(session.notifyTimer)
    session.characteristic?.removeEventListener('characteristicvaluechanged', session.onValue)
    session.device.removeEventListener('gattserverdisconnected', session.onDisconnect)
    if (sessionRef.current === session) sessionRef.current = null
    session.device.gatt?.disconnect()
    logStep('Disconnected')
    setStatus('disconnected')
    setForce(null)
  }

  // The board sends the force as text, e.g. "42.5"
  function showReading(data: DataView, source: string) {
    try {
      const text = new TextDecoder().decode(data)
      setRawValues((values) => [`${source}: "${text}"`, ...values].slice(0, 20))
      const value = parseFloat(text)
      if (!Number.isFinite(value)) return
      setForce(value)
      setPeak((best) => (best === null ? value : Math.max(best, value)))
    } catch (err) {
      logStep(`Decode error: ${errorText(err)}`)
    }
  }

  async function pollReadings(session: Session, reason: string) {
    if (!session.active || session.polling) return
    session.polling = true
    window.clearTimeout(session.notifyTimer)
    logStep(`${reason}, reading values directly`)

    let lastError = ''
    while (session.active) {
      const startedAt = Date.now()
      try {
        const data = await session.characteristic.readValue()
        if (!session.active) return
        lastError = ''
        showReading(data, 'read')
      } catch (err) {
        if (!session.active) return
        // Log a repeating error once instead of 5 times a second
        const text = errorText(err)
        if (text !== lastError) logStep(`Read error: ${text}`)
        lastError = text
        if (!session.device.gatt.connected) {
          endSession(session)
          return
        }
      }
      const wait = Math.max(0, POLL_INTERVAL_MS - (Date.now() - startedAt))
      await new Promise((resolve) => setTimeout(resolve, wait))
    }
  }

  async function connectToBand() {
    const bluetooth = (navigator as any).bluetooth
    if (!bluetooth) {
      setError('Bluetooth is not available here. Open this page in Chrome.')
      return
    }

    setError('')
    setSteps([])
    setRawValues([])
    setStatus('connecting')
    let session: Session | null = null
    try {
      const device = await bluetooth.requestDevice({
        filters: [{ namePrefix: 'StretchPanda' }],
        optionalServices: [SERVICE_UUID],
      })
      const current: Session = {
        active: true,
        polling: false,
        device,
        characteristic: null,
        onValue: (event) => {
          // readValue() also fires this event, so ignore it while polling
          if (!current.active || current.polling) return
          window.clearTimeout(current.notifyTimer)
          showReading(event.target.value, 'notify')
        },
        onDisconnect: () => endSession(current),
      }
      session = current
      sessionRef.current = current
      // Use addEventListener, not on... properties: iOS browsers supply their own
      // Web Bluetooth objects, which may ignore those properties.
      device.addEventListener('gattserverdisconnected', current.onDisconnect)

      const server = await device.gatt.connect()
      logStep('Connected')
      const service = await server.getPrimaryService(SERVICE_UUID)
      logStep('Service found')
      const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID)
      logStep('Characteristic found')
      if (!current.active) return

      current.characteristic = characteristic
      setPeak(null)
      setStatus('connected')
      characteristic.addEventListener('characteristicvaluechanged', current.onValue)
      current.notifyTimer = window.setTimeout(
        () => pollReadings(current, `No notification within ${NOTIFY_TIMEOUT_MS / 1000} seconds`),
        NOTIFY_TIMEOUT_MS,
      )
      try {
        await characteristic.startNotifications()
        if (current.active) logStep('Notifications started')
      } catch (err) {
        logStep(`Notification error: ${errorText(err)}`)
        pollReadings(current, 'Notifications failed')
      }
    } catch (err) {
      logStep(`Error: ${errorText(err)}`)
      endSession(session)
      setStatus('disconnected')
      setError('Could not connect: ' + ((err as Error)?.message ?? String(err)))
    }
  }

  const connected = status === 'connected'
  // The test signal runs from 0 to 100
  const fill = Math.min(Math.max(force ?? 0, 0), 100)

  return (
    <main
      className="min-h-dvh sm:flex sm:items-center sm:justify-center sm:p-8"
      style={{
        background:
          'linear-gradient(to bottom, var(--color-ink) 0 var(--header-height), var(--color-page) var(--header-height) 100%)',
      }}
    >
      <section
        className="relative mx-auto flex min-h-dvh w-full max-w-[390px] flex-col overflow-hidden bg-cream text-ink sm:min-h-[844px] sm:rounded-[38px] sm:shadow-[0_24px_80px_rgba(45,35,29,0.22)]"
        aria-label="StretchPanda home screen"
      >
        <header className="flex h-(--header-height) items-start justify-center bg-ink px-7 pt-[52px]">
          <div className="flex items-center gap-1.5" aria-label="StretchPanda logo">
            <PandaLogo />

            <h1 className="wordmark text-left text-[23px] uppercase leading-none tracking-[-0.075em] text-cream">
              StretchPanda
            </h1>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center justify-between gap-6 px-6 py-8">
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-brown">
            <span
              className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-brown' : 'border-2 border-brown'}`}
            />
            {connected ? 'Band connected' : status === 'connecting' ? 'Connecting...' : 'Band not connected'}
          </p>

          <div
            className="flex h-[270px] w-[270px] shrink-0 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(var(--color-brown) ${fill}%, var(--color-brown-faint) 0)` }}
          >
            <div className="flex h-[234px] w-[234px] flex-col items-center justify-center rounded-full bg-cream">
              <span className="text-7xl font-bold tabular-nums">
                {formatForce(force)}
              </span>
              <span className="text-sm font-semibold text-brown">Test reading</span>
            </div>
          </div>

          <div className="flex w-full items-center justify-between rounded-3xl bg-brown px-6 py-4 text-cream">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest">Peak</p>
              <p className="text-4xl font-bold tabular-nums">
                {formatForce(peak)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPeak(null)}
              disabled={peak === null}
              className={`${BUTTON_BASE} rounded-full bg-cream px-5 py-2.5 text-sm text-ink shadow-[0_4px_0_var(--color-ink)] active:translate-y-1 disabled:opacity-50`}
            >
              Reset
            </button>
          </div>

          <div className="w-full text-center">
            {error && <p role="alert" className="mb-3 text-sm">{error}</p>}
            <button
              type="button"
              onClick={connected ? () => endSession(sessionRef.current) : connectToBand}
              disabled={status === 'connecting'}
              className={`${BUTTON_BASE} w-full rounded-2xl bg-brown py-4 text-lg text-cream shadow-[0_6px_0_var(--color-ink)] active:translate-y-1.5 disabled:opacity-60`}
            >
              {connected ? 'Disconnect' : 'Connect to StretchPanda'}
            </button>
            {SHOW_LOG && steps.length > 0 && (
              <div
                aria-label="Bluetooth debug log"
                className="mt-5 max-h-40 select-text overflow-y-auto rounded-xl border border-brown p-3 text-left font-mono text-[11px] leading-snug break-words"
              >
                <LogLines lines={steps} />
                {rawValues.length > 0 && <p className="mt-2 font-bold">Raw values, newest first</p>}
                <LogLines lines={rawValues} />
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
