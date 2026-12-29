const SERVICE_UUID = "12345678-1234-5678-1234-56789abcdef0";
const CHARACTERISTIC_UUID = "abcdef01-1234-5678-1234-56789abcdef0";

async function connectToBand() {
  try {
    // 1. Scan for the Arduino Nano ESP32
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "StretchPanda" }],
      optionalServices: [SERVICE_UUID]
    });

    // 2. Connect to GATT Server
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

    // 3. Listen for live force updates from the load cell
    await characteristic.startNotifications();
    characteristic.addEventListener("characteristicvaluechanged", (event) => {
      const decoder = new TextDecoder("utf-8");
      const forceValue = parseFloat(decoder.decode(event.target.value));
      updateForceUI(forceValue);
    });
  } catch (error) {
    console.error("Bluetooth connection failed:", error);
  }
}
