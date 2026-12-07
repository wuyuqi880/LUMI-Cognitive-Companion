#include <DHT.h>

// ESP32-WROOM demo wiring: DHT22 DATA -> GPIO 4, LDR divider -> GPIO 34,
// capacitive touch pad -> GPIO 27 (T7). See firmware/README.md before wiring.
constexpr uint8_t DHT_PIN = 4;
constexpr uint8_t LIGHT_PIN = 34;
constexpr uint8_t TOUCH_PIN = 27;
constexpr uint32_t SENSOR_INTERVAL_MS = 1000;

#define DHT_TYPE DHT22
DHT dht(DHT_PIN, DHT_TYPE);

uint32_t lastSensorReport = 0;
uint32_t lastTouchReport = 0;
uint16_t touchBaseline = 0;
bool wasTouched = false;

void setup() {
  Serial.begin(115200);
  analogReadResolution(12);
  pinMode(LIGHT_PIN, INPUT);
  dht.begin();
  delay(1500);

  uint32_t total = 0;
  for (int i = 0; i < 24; ++i) {
    total += touchRead(TOUCH_PIN);
    delay(20);
  }
  touchBaseline = total / 24;
  if (touchBaseline == 0) touchBaseline = 1;
}

void loop() {
  const uint32_t now = millis();
  const uint16_t touchValue = touchRead(TOUCH_PIN);
  // Capacitive touch values fall when a finger contacts the pad.
  const bool touched = touchValue < (touchBaseline * 0.65f);
  if (touched && !wasTouched && now - lastTouchReport > 350) {
    Serial.println("{\"type\":\"touch\",\"touch\":true}");
    lastTouchReport = now;
  }
  wasTouched = touched;

  if (now - lastSensorReport >= SENSOR_INTERVAL_MS) {
    lastSensorReport = now;
    const float temperatureC = dht.readTemperature();
    const float humidityPct = dht.readHumidity();
    const uint16_t rawLight = analogRead(LIGHT_PIN);
    // Approximate lux conversion for a common 10 kΩ LDR divider; calibrate per build.
    const float lightLux = (rawLight / 4095.0f) * 3000.0f;
    if (!isnan(temperatureC) && !isnan(humidityPct)) {
      Serial.printf(
        "{\"type\":\"sensors\",\"temperatureC\":%.1f,\"humidityPct\":%.1f,\"lightLux\":%.0f}\n",
        temperatureC, humidityPct, lightLux
      );
    }
  }
  delay(8);
}
