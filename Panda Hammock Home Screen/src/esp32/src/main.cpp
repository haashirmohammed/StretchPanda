#include <Arduino.h>
#include <BLE.h>
#include <HX711.h>
#include <Preferences.h>

// These must match SERVICE_UUID and CHARACTERISTIC_UUID in the web app (src/App.tsx).
// FORCE_UUID is also in force-reader/read_force.py.
static const BLEUUID SERVICE_UUID("12345678-1234-5678-1234-56789abcdef0");
static const BLEUUID FORCE_UUID("abcdef01-1234-5678-1234-56789abcdef0");

// HX711 load cell amplifier wiring.
static const uint8_t HX711_DT_PIN = D2;
static const uint8_t HX711_SCK_PIN = D3;

static const uint32_t SEND_INTERVAL_MS = 100;
static const uint32_t PRINT_INTERVAL_MS = 500;

// The HX711 gives about 10 readings a second, so 1 second of silence is a fault.
static const uint32_t SENSOR_TIMEOUT_MS = 1000;
static const int SETTLE_SAMPLES = 5;    // ignored after the HX711 (re)appears
static const int AVERAGE_SAMPLES = 10;  // averaged by "t" and "c", about 1 second

// A calibration weight must move the reading at least this much. A smaller
// change means the load cell is not wired correctly or nothing is hanging on it.
static const long MIN_CALIBRATION_COUNTS = 2000;
static const float MAX_CALIBRATION_LBS = 880.0f;  // the load cell is rated 400 kg

// Name the calibration is saved under. Changing it would lose saved calibrations.
static const char *const CALIBRATION_KEY = "countsPerLb";

static const char *const ZEROING_MESSAGE = "Zeroing, keep the load off...";

// The HX711 reports these when its input is beyond what it can measure.
static const long RAW_MAX = 0x7FFFFF;
static const long RAW_MIN = -0x800000;

enum class Fault { Starting, NoResponse, OutOfRange, None };
enum class Job { None, Zero, Calibrate };

HX711 hx711;
Preferences prefs;

Fault fault = Fault::Starting;  // until the first good reading
uint32_t lastSampleMs = 0;
int settleLeft = SETTLE_SAMPLES;
long rawReading = 0;

bool zeroed = false;
long zeroCounts = 0;
float countsPerLb = 0;  // 0 means not calibrated

// "t" and "c" collect samples in the background so Bluetooth keeps running.
Job job = Job::None;
float jobLbs = 0;
int64_t jobSum = 0;
int jobCount = 0;

BLECharacteristic forceChr;
uint32_t lastSend = 0;
uint32_t lastPrint = 0;

// True when the sensor is working and has been zeroed.
bool sensorReady() {
  return fault == Fault::None && zeroed;
}

// How far the latest reading is from zero, in raw counts.
long rawChange() {
  return rawReading - zeroCounts;
}

// Force in pounds, or NAN when there is no trustworthy reading.
float readForceLbs() {
  if (!sensorReady() || countsPerLb == 0) return NAN;
  float lbs = rawChange() / countsPerLb;
  return fabsf(lbs) < 0.05f ? 0.0f : lbs;  // avoid sending "-0.0"
}

void startJob(Job newJob, float lbs = 0) {
  job = newJob;
  jobLbs = lbs;
  jobSum = 0;
  jobCount = 0;
}

void finishJob() {
  long average = jobSum / jobCount;
  Job finished = job;
  job = Job::None;

  if (finished == Job::Zero) {
    zeroCounts = average;
    zeroed = true;
    Serial.printf("Zeroed at raw %ld\n", zeroCounts);
    return;
  }

  // The sign is kept, so it does not matter which way the cell is wired.
  long change = average - zeroCounts;
  if (labs(change) < MIN_CALIBRATION_COUNTS) {
    Serial.printf("Calibration failed: raw only changed by %ld. Check the weight and wiring.\n", change);
    return;
  }
  countsPerLb = change / jobLbs;
  bool saved = prefs.putFloat(CALIBRATION_KEY, countsPerLb) > 0;
  Serial.printf("Calibrated: %.2f counts per lb%s\n", countsPerLb,
                saved ? ", saved" : ". WARNING: could not save, it will be lost on restart");
}

void setFault(Fault newFault) {
  if (fault == newFault) return;
  fault = newFault;
  settleLeft = SETTLE_SAMPLES;
  if (job == Job::Calibrate) Serial.println("Calibration cancelled: sensor problem");
  // Zeroing starts over when the sensor recovers; calibration must be asked for again.
  if (job != Job::None) startJob(job == Job::Zero ? Job::Zero : Job::None);
}

// Report a fault if there has been no good sample for too long.
void checkSensorTimeout() {
  if (millis() - lastSampleMs > SENSOR_TIMEOUT_MS) setFault(Fault::NoResponse);
}

// Take a reading if one is waiting. Never blocks: HX711::read() waits forever
// when the chip is missing, so it is only called once data is ready.
void updateSensor() {
  if (!hx711.is_ready()) {
    checkSensorTimeout();
    return;
  }

  long raw = hx711.read();
  // A working HX711 releases the data line after each reading. If it is still
  // low, the line is stuck and the reading is meaningless.
  if (hx711.is_ready()) {
    checkSensorTimeout();
    return;
  }

  lastSampleMs = millis();
  rawReading = raw;
  if (raw >= RAW_MAX || raw <= RAW_MIN) {
    setFault(Fault::OutOfRange);
    return;
  }
  if (fault != Fault::None && settleLeft > 0) {
    settleLeft--;
    return;
  }
  fault = Fault::None;

  if (job != Job::None) {
    jobSum += raw;
    if (++jobCount >= AVERAGE_SAMPLES) finishJob();
  }
}

void runCommand(const char *line) {
  Serial.printf("> %s\n", line);
  float lbs = 0;
  char extra;

  if (strcmp(line, "t") == 0) {
    Serial.println(ZEROING_MESSAGE);
    startJob(Job::Zero);
  } else if (sscanf(line, "c %f %c", &lbs, &extra) == 1) {
    if (!(lbs > 0 && lbs <= MAX_CALIBRATION_LBS)) {
      Serial.printf("The weight must be more than 0 and at most %.0f lb\n", MAX_CALIBRATION_LBS);
    } else if (!sensorReady() || job != Job::None) {
      Serial.println("Not ready to calibrate: wait for a zeroed, working sensor");
    } else {
      Serial.printf("Calibrating with %.2f lb, keep it still...\n", lbs);
      startJob(Job::Calibrate, lbs);
    }
  } else if (strcmp(line, "u") == 0) {
    // Go back to raw values. The old scale is printed in case it is wanted again.
    if (job == Job::Calibrate) startJob(Job::None);
    bool removed = !prefs.isKey(CALIBRATION_KEY) || prefs.remove(CALIBRATION_KEY);
    Serial.printf("Calibration removed (was %.2f counts per lb)%s\n", countsPerLb,
                  removed ? "" : ". WARNING: could not erase it, it will return on restart");
    countsPerLb = 0;
  } else {
    Serial.println("Commands: t = zero, c 25 = calibrate with a 25 lb weight, u = uncalibrate");
  }
}

// Collect typed characters until Enter, without waiting for them.
void readCommands() {
  static char line[32];
  static size_t length = 0;
  while (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '\r' || c == '\n') {
      line[length] = '\0';
      if (length > 0) runCommand(line);
      length = 0;
    } else if ((c == '\b' || c == 0x7F) && length > 0) {
      length--;
    } else if (isprint((unsigned char)c) && length < sizeof(line) - 1) {
      line[length++] = c;
    }
  }
}

void printStatus() {
  if (fault == Fault::Starting) {
    Serial.println("Waiting for the HX711...");
  } else if (fault == Fault::NoResponse) {
    Serial.println("ERROR: HX711 not responding. Check 3.3V, GND, DT on D2 and SCK on D3.");
  } else if (fault == Fault::OutOfRange) {
    Serial.println("ERROR: HX711 reading out of range. Check the load cell wires.");
  } else if (!zeroed) {
    Serial.println(ZEROING_MESSAGE);
  } else if (countsPerLb == 0) {
    Serial.printf("Raw: %ld (change %ld), not calibrated\n", rawReading, rawChange());
  } else {
    Serial.printf("Force: %.1f lb\n", readForceLbs());
  }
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

  hx711.begin(HX711_DT_PIN, HX711_SCK_PIN);
  // The library leaves this pin floating, so a missing HX711 could look ready.
  pinMode(HX711_DT_PIN, INPUT_PULLUP);
  lastSampleMs = millis();

  prefs.begin("stretchpanda");
  countsPerLb = prefs.getFloat(CALIBRATION_KEY, 0);
  if (!isfinite(countsPerLb)) countsPerLb = 0;
  startJob(Job::Zero);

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
  forceChr.setValue(String(""));  // empty until there is a real reading

  if (!server.start()) halt("start server");

  BLEAdvertising advertising = BLE.getAdvertising();
  advertising.addServiceUUID(SERVICE_UUID);
  if (!advertising.start()) halt("start advertising");

  Serial.println("StretchPanda ready, waiting for a connection");
}

void loop() {
  updateSensor();
  readCommands();

  if (millis() - lastPrint >= PRINT_INTERVAL_MS) {
    lastPrint = millis();
    printStatus();
  }

  if (millis() - lastSend < SEND_INTERVAL_MS) {
    delay(1);
    return;
  }
  lastSend = millis();

  float lbs = readForceLbs();
  if (isnan(lbs)) {
    // Send nothing, and clear the value so the app cannot read an old one.
    forceChr.setValue(String(""));
    return;
  }

  // The web app expects the force as text, e.g. "42.5".
  forceChr.setValue(String(lbs, 1));
  if (forceChr.getSubscribedCount() > 0) {
    forceChr.notify();
  }
}
