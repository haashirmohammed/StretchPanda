import { useEffect, useRef, useState } from 'react'

const SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0'
const CHARACTERISTIC_UUID = 'abcdef01-1234-5678-1234-56789abcdef0'

// How long to wait for a notification before reading the value directly
const NOTIFY_TIMEOUT_MS = 2000
const POLL_INTERVAL_MS = 200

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
            <svg
              className="h-[26px] w-[30px] shrink-0"
            viewBox="0 0 170 150"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-label="Seated panda resting in a hammock"
          >
            <path
              d="M8 12H162"
              stroke="#FFFFFF"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M17 15L23 114M153 15L147 114"
              stroke="#FFFFFF"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M23 108C46 143 123 147 147 108"
              stroke="#FFFFFF"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M27 111C52 128 117 131 143 111"
              stroke="#FFFFFF"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeDasharray="4 5"
              opacity="0.7"
            />

            <g transform="rotate(-5 85 76)">
              <path
                d="M59 70C51 82 49 104 58 119C69 128 102 127 113 113C119 94 111 76 99 68Z"
                fill="var(--color-brown)"
              />
              <ellipse cx="84" cy="57" rx="32" ry="29" fill="var(--color-cream)" />
              <ellipse cx="61" cy="37" rx="11" ry="12" fill="var(--color-brown)" />
              <ellipse cx="108" cy="39" rx="11" ry="12" fill="var(--color-brown)" />
              <ellipse
                cx="72"
                cy="56"
                rx="8"
                ry="12"
                fill="var(--color-brown)"
                transform="rotate(32 72 56)"
              />
              <ellipse
                cx="97"
                cy="57"
                rx="8"
                ry="12"
                fill="var(--color-brown)"
                transform="rotate(-28 97 57)"
              />
              <circle cx="73" cy="56" r="2.5" fill="#111111" />
              <circle cx="96" cy="57" r="2.5" fill="#111111" />
              <ellipse cx="84" cy="71" rx="12" ry="9" fill="#FFF2B5" />
              <path
                d="M79 68C79 64 89 64 90 68C89 73 80 73 79 68Z"
                fill="var(--color-brown)"
              />
              <path
                d="M84.5 73V77M84.5 77C81 77 79 76 77.5 74.5M84.5 77C88 77 90 76 91.5 74.5"
                stroke="var(--color-brown)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              <path
                d="M67 79C62 91 68 99 83 105"
                stroke="var(--color-brown)"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M103 78C106 89 101 98 89 105"
                stroke="var(--color-brown)"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <ellipse
                cx="57"
                cy="116"
                rx="18"
                ry="12"
                fill="var(--color-brown)"
                transform="rotate(-12 57 116)"
              />
              <ellipse
                cx="110"
                cy="116"
                rx="18"
                ry="12"
                fill="var(--color-brown)"
                transform="rotate(12 110 116)"
              />
              <ellipse cx="109" cy="114" rx="7" ry="5" fill="var(--color-cream)" opacity="0.55" />
            </g>
            </svg>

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
                {force === null ? '--' : force.toFixed(1)}
              </span>
              <span className="text-sm font-semibold text-brown">Test reading</span>
            </div>
          </div>

          <div className="flex w-full items-center justify-between rounded-3xl bg-brown px-6 py-4 text-cream">
            <div>
              <p className="text-xs font-semibold uppercase tracking-widest">Peak</p>
              <p className="text-4xl font-bold tabular-nums">
                {peak === null ? '--' : peak.toFixed(1)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPeak(null)}
              disabled={peak === null}
              className="cursor-pointer rounded-full border-2 border-ink bg-cream px-5 py-2.5 text-sm font-bold text-ink shadow-[0_4px_0_var(--color-ink)] transition active:translate-y-1 active:shadow-none disabled:cursor-default disabled:opacity-50"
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
              className="w-full cursor-pointer rounded-2xl border-2 border-ink bg-brown py-4 text-lg font-bold text-cream shadow-[0_6px_0_var(--color-ink)] transition active:translate-y-1.5 active:shadow-none disabled:cursor-default disabled:opacity-60"
            >
              {connected ? 'Disconnect' : 'Connect to StretchPanda'}
            </button>
            {steps.length > 0 && (
              <div
                aria-label="Bluetooth debug log"
                className="mt-5 max-h-40 select-text overflow-y-auto rounded-xl border border-brown p-3 text-left font-mono text-[11px] leading-snug break-words"
              >
                {steps.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
                {rawValues.length > 0 && <p className="mt-2 font-bold">Raw values, newest first</p>}
                {rawValues.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  )
}
