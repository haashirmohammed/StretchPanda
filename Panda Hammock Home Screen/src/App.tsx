import { useEffect, useRef, useState } from 'react'

const SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0'
const CHARACTERISTIC_UUID = 'abcdef01-1234-5678-1234-56789abcdef0'

type Status = 'disconnected' | 'connecting' | 'connected'

export default function App() {
  const [status, setStatus] = useState<Status>('disconnected')
  const [force, setForce] = useState<number | null>(null)
  const [peak, setPeak] = useState<number | null>(null)
  const [error, setError] = useState('')
  const deviceRef = useRef<any>(null)

  // Disconnect if the app is closed
  useEffect(() => () => deviceRef.current?.gatt?.disconnect(), [])

  function handleDisconnect() {
    setStatus('disconnected')
    setForce(null)
  }

  async function connectToBand() {
    const bluetooth = (navigator as any).bluetooth
    if (!bluetooth) {
      setError('Bluetooth is not available here. Open this page in Chrome.')
      return
    }

    setError('')
    setStatus('connecting')
    try {
      const device = await bluetooth.requestDevice({
        filters: [{ namePrefix: 'StretchPanda' }],
        optionalServices: [SERVICE_UUID],
      })
      deviceRef.current = device
      device.ongattserverdisconnected = handleDisconnect

      const server = await device.gatt.connect()
      const service = await server.getPrimaryService(SERVICE_UUID)
      const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID)

      setPeak(null)
      characteristic.oncharacteristicvaluechanged = (event: any) => {
        const value = parseFloat(new TextDecoder().decode(event.target.value))
        if (!Number.isFinite(value)) return
        setForce(value)
        setPeak((best) => (best === null ? value : Math.max(best, value)))
      }
      await characteristic.startNotifications()
      setStatus('connected')
    } catch (err) {
      deviceRef.current?.gatt?.disconnect()
      setStatus('disconnected')
      setError('Could not connect: ' + (err as Error).message)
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
          'linear-gradient(to bottom, #030303 0 112px, #ddd9d1 112px 100%)',
      }}
    >
      <section
        className="relative mx-auto flex min-h-dvh w-full max-w-[390px] flex-col overflow-hidden bg-[#fceb95] text-[#030303] sm:min-h-[844px] sm:rounded-[38px] sm:shadow-[0_24px_80px_rgba(45,35,29,0.22)]"
        aria-label="StretchPanda home screen"
      >
        <header className="flex h-[112px] items-start justify-center bg-[#030303] px-7 pt-[52px]">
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
                fill="#704B47"
              />
              <ellipse cx="84" cy="57" rx="32" ry="29" fill="#FCEB95" />
              <ellipse cx="61" cy="37" rx="11" ry="12" fill="#704B47" />
              <ellipse cx="108" cy="39" rx="11" ry="12" fill="#704B47" />
              <ellipse
                cx="72"
                cy="56"
                rx="8"
                ry="12"
                fill="#704B47"
                transform="rotate(32 72 56)"
              />
              <ellipse
                cx="97"
                cy="57"
                rx="8"
                ry="12"
                fill="#704B47"
                transform="rotate(-28 97 57)"
              />
              <circle cx="73" cy="56" r="2.5" fill="#111111" />
              <circle cx="96" cy="57" r="2.5" fill="#111111" />
              <ellipse cx="84" cy="71" rx="12" ry="9" fill="#FFF2B5" />
              <path
                d="M79 68C79 64 89 64 90 68C89 73 80 73 79 68Z"
                fill="#704B47"
              />
              <path
                d="M84.5 73V77M84.5 77C81 77 79 76 77.5 74.5M84.5 77C88 77 90 76 91.5 74.5"
                stroke="#704B47"
                strokeWidth="1.5"
                strokeLinecap="round"
              />

              <path
                d="M67 79C62 91 68 99 83 105"
                stroke="#704B47"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <path
                d="M103 78C106 89 101 98 89 105"
                stroke="#704B47"
                strokeWidth="15"
                strokeLinecap="round"
              />
              <ellipse
                cx="57"
                cy="116"
                rx="18"
                ry="12"
                fill="#704B47"
                transform="rotate(-12 57 116)"
              />
              <ellipse
                cx="110"
                cy="116"
                rx="18"
                ry="12"
                fill="#704B47"
                transform="rotate(12 110 116)"
              />
              <ellipse cx="109" cy="114" rx="7" ry="5" fill="#FCEB95" opacity="0.55" />
            </g>
            </svg>

            <h1 className="wordmark text-left text-[23px] uppercase leading-none tracking-[-0.075em] text-[#fceb95]">
              StretchPanda
            </h1>
          </div>
        </header>

        <div className="flex flex-1 flex-col items-center justify-between gap-6 px-6 py-8">
          <p role="status" className="flex items-center gap-2 text-sm font-semibold text-[#704b47]">
            <span
              className={`h-2.5 w-2.5 rounded-full ${connected ? 'bg-[#704b47]' : 'border-2 border-[#704b47]'}`}
            />
            {connected ? 'Band connected' : status === 'connecting' ? 'Connecting...' : 'Band not connected'}
          </p>

          <div
            className="flex h-[270px] w-[270px] shrink-0 items-center justify-center rounded-full"
            style={{ background: `conic-gradient(#704b47 ${fill}%, rgba(112,75,71,0.18) 0)` }}
          >
            <div className="flex h-[234px] w-[234px] flex-col items-center justify-center rounded-full bg-[#fceb95]">
              <span className="text-7xl font-bold tabular-nums">
                {force === null ? '--' : force.toFixed(1)}
              </span>
              <span className="text-sm font-semibold text-[#704b47]">Test reading</span>
            </div>
          </div>

          <div className="flex w-full items-center justify-between rounded-3xl bg-[#704b47] px-6 py-4 text-[#fceb95]">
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
              className="cursor-pointer rounded-full border-2 border-[#030303] bg-[#fceb95] px-5 py-2.5 text-sm font-bold text-[#030303] shadow-[0_4px_0_#030303] transition active:translate-y-1 active:shadow-none disabled:cursor-default disabled:opacity-50"
            >
              Reset
            </button>
          </div>

          <div className="w-full text-center">
            {error && <p role="alert" className="mb-3 text-sm">{error}</p>}
            <button
              type="button"
              onClick={connected ? () => deviceRef.current?.gatt?.disconnect() : connectToBand}
              disabled={status === 'connecting'}
              className="w-full cursor-pointer rounded-2xl border-2 border-[#030303] bg-[#704b47] py-4 text-lg font-bold text-[#fceb95] shadow-[0_6px_0_#030303] transition active:translate-y-1.5 active:shadow-none disabled:cursor-default disabled:opacity-60"
            >
              {connected ? 'Disconnect' : 'Connect to StretchPanda'}
            </button>
          </div>
        </div>
      </section>
    </main>
  )
}
