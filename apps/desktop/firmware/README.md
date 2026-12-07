# ESP32 demo firmware

This serial protocol bridges the physical pet to the LUMI desktop app. The sample targets an ESP32-WROOM development board. Install the Arduino ESP32 board package and the `DHT sensor library` (which depends on `Adafruit Unified Sensor`) before opening `lumi_esp32/lumi_esp32.ino`.

## Example wiring

| Part | ESP32 pin |
|---|---|
| DHT22 data | GPIO 4 (use a 10 kΩ pull-up to 3.3 V if the module lacks one) |
| LDR voltage divider output | GPIO 34 (ADC input) |
| Capacitive touch pad | GPIO 27 / T7 |
| Shared sensor ground | GND |

Use 3.3 V logic. For the LDR, connect a photoresistor and fixed resistor as a voltage divider and connect the midpoint to GPIO 34. Keep the touch pad isolated from the ESP32 ground plane. ESP32 variants use different touch-capable pins; change `TOUCH_PIN` for the board in hand.

## Serial protocol

Select the board in **Style → Connections → Connect ESP32**. The app opens the selected port at 115200 baud and accepts one JSON object per line:

```json
{"type":"sensors","temperatureC":25.4,"humidityPct":52.0,"lightLux":420}
{"type":"touch","touch":true}
```

Sensor messages update the three workbench readings and their explanation. A touch message makes the desktop cat react and adds a greeting to the conversation. The firmware estimates lux from the ADC voltage; calibrate that mapping for the actual LDR circuit before relying on the number.
