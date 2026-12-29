#include <Arduino.h>
#include <BLE.h>

// These must match SERVICE_UUID and CHARACTERISTIC_UUID in the web app (app.js).
static const BLEUUID SERVICE_UUID("12345678-1234-5678-1234-56789abcdef0");
static const BLEUUID FORCE_UUID("abcdef01-1234-5678-1234-56789abcdef0");

// Analog force sensor input. Change this to match your wiring.
static const uint8_t FORCE_PIN = A0;
static const uint32_t SEND_INTERVAL_MS = 100;

// PLACEHOLDER calibration: replace both using known weights.
static const float ZERO_COUNTS = 0.0f;              // ADC reading with no load
static const float LBS_PER_COUNT = 150.0f / 4095.0f;  // assumes full scale = 150 lbs

BLECharacteristic forceChr;
uint32_t lastSend = 0;

// TEMPORARY: fake ramp for testing Bluetooth without a sensor. Real version:
//   return (analogRead(FORCE_PIN) - ZERO_COUNTS) * LBS_PER_COUNT;
float readForceLbs() {
  static float fake = 0;
  fake += 1.5;
  if (fake > 100) fake = 0;
  return fake;
}

// Report a setup failure forever, so it is visible whenever the monitor opens.
void halt(const char *step) {
  while (true) {
    Serial.printf("BLE setup failed: %s\n", step);
    delay(1000);
  }
}

void setup() {
  Serial.begin(115200);
  pinMode(FORCE_PIN, INPUT);

  if (!BLE.begin("StretchPanda")) halt("begin");

  BLEServer server = BLE.createServer();
  if (!server) halt("create server");

  server.onConnect([](BLEServer, const BLEConnInfo &) {
    Serial.println("Client connected");
  });
  server.onDisconnect([](BLEServer, const BLEConnInfo &, uint8_t) {
    Serial.println("Client disconnected, advertising again");
    BLE.startAdvertising();
  });

  BLEService service = server.createService(SERVICE_UUID);
  if (!service) halt("create service");

  forceChr = service.createCharacteristic(
      FORCE_UUID, BLEProperty::Read | BLEProperty::Notify, BLEPermission::ReadOpen);
  if (!forceChr) halt("create characteristic");
  forceChr.setValue(String("0.0"));

  if (!server.start()) halt("start server");

  BLEAdvertising advertising = BLE.getAdvertising();
  advertising.addServiceUUID(SERVICE_UUID);
  if (!advertising.start()) halt("start advertising");

  Serial.println("StretchPanda ready, waiting for a connection");
}

void loop() {
  if (millis() - lastSend < SEND_INTERVAL_MS) {
    delay(1);
    return;
  }
  lastSend = millis();

  // The web app expects the force as text, e.g. "42.5".
  forceChr.setValue(String(readForceLbs(), 1));
  if (forceChr.getSubscribedCount() > 0) {
    forceChr.notify();
  }
}
