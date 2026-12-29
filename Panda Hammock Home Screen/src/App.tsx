import { useEffect, useRef, useState } from 'react'

const SERVICE_UUID = '12345678-1234-5678-1234-56789abcdef0'
const CHARACTERISTIC_UUID = 'abcdef01-1234-5678-1234-56789abcdef0'

export default function BandConnect() {
  const [status, setStatus] = useState('Disconnected')
  const [force, setForce] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const deviceRef = useRef<any>(null)

  // Disconnect if this screen is closed
  useEffect(() => () => deviceRef.current?.gatt?.disconnect(), [])

  function handleDisconnect() {
    setStatus('Disconnected')
    setForce(null)
    setBusy(false)
  }

  async function connectToBand() {
    const bluetooth = (navigator as any).bluetooth
    if (!bluetooth) {
      setStatus('Web Bluetooth is not available. Use Chrome on Android with an https:// link.')
      return
    }

    setBusy(true)
    try {
      setStatus('Choose StretchPanda in the list...')
      const device = await bluetooth.requestDevice({
        filters: [{ namePrefix: 'StretchPanda' }],
        optionalServices: [SERVICE_UUID],
      })
      deviceRef.current = device
      // Assigning (not adding) avoids duplicate listeners on reconnect
      device.ongattserverdisconnected = handleDisconnect

      setStatus('Connecting...')
      const server = await device.gatt.connect()
      const service = await server.getPrimaryService(SERVICE_UUID)
      const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID)

      characteristic.oncharacteristicvaluechanged = (event: any) => {
        const value = parseFloat(new TextDecoder().decode(event.target.value))
        if (Number.isFinite(value)) setForce(value)
      }
      await characteristic.startNotifications()
      setStatus('Connected')
    } catch (error) {
      deviceRef.current?.gatt?.disconnect()
      setStatus('Could not connect: ' + (error as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center text-black">
      <div className="text-7xl font-bold tabular-nums">
        {force === null ? '--' : force.toFixed(1)}
      </div>
      <p className="text-sm">Test data only</p>
      <button
        type="button"
        onClick={connectToBand}
        disabled={busy}
        className="rounded-full bg-black px-6 py-3 text-lg font-semibold text-[#fceb95] disabled:opacity-50"
      >
        Connect to StretchPanda
      </button>
      <p role="status">{status}</p>
    </div>
  )
}
