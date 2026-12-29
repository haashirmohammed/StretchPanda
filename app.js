const SERVICE_UUID = "12345678-1234-5678-1234-56789abcdef0";
const CHARACTERISTIC_UUID = "abcdef01-1234-5678-1234-56789abcdef0";

// Screen elements
function addElement(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  document.body.appendChild(element);
  return element;
}

const connectButton = addElement("button", "Connect to StretchPanda");
const statusLine = addElement("p", "Disconnected");
const forceDisplay = addElement("div", "--");
forceDisplay.style.fontSize = "6rem";

function updateForceUI(forceValue) {
  if (Number.isFinite(forceValue)) {
    forceDisplay.textContent = forceValue.toFixed(1);
  }
}

async function connectToBand() {
  if (!navigator.bluetooth) {
    statusLine.textContent = "Web Bluetooth is not available. Use Chrome on Android with an https:// link.";
    return;
  }

  let device;
  connectButton.disabled = true;
  try {
    // 1. Scan for the Arduino Nano ESP32
    statusLine.textContent = "Choose StretchPanda in the list...";
    device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: "StretchPanda" }],
      optionalServices: [SERVICE_UUID]
    });
    device.addEventListener("gattserverdisconnected", () => {
      statusLine.textContent = "Disconnected";
      forceDisplay.textContent = "--";
      connectButton.disabled = false;
    }, { once: true });

    // 2. Connect to GATT Server
    statusLine.textContent = "Connecting...";
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(SERVICE_UUID);
    const characteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

    // 3. Listen for live force updates from the load cell
    characteristic.addEventListener("characteristicvaluechanged", (event) => {
      const decoder = new TextDecoder("utf-8");
      const forceValue = parseFloat(decoder.decode(event.target.value));
      updateForceUI(forceValue);
    });
    await characteristic.startNotifications();
    statusLine.textContent = "Connected";
  } catch (error) {
    console.error("Bluetooth connection failed:", error);
    if (device && device.gatt.connected) device.gatt.disconnect();
    statusLine.textContent = "Could not connect: " + error.message;
    connectButton.disabled = false;
  }
}

connectButton.addEventListener("click", connectToBand);
