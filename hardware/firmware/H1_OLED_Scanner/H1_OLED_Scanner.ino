#include <Wire.h>

void setup() {
  Serial.begin(115200);

  Wire.begin(19, 18);

  Serial.println();
  Serial.println("LUMI OLED I2C Scanner");
}

void loop() {
  int devicesFound = 0;

  Serial.println("Scanning...");

  for (int address = 1; address < 127; address++) {
    Wire.beginTransmission(address);
    int result = Wire.endTransmission();

    if (result == 0) {
      Serial.print("I2C device found at 0x");

      if (address < 16) {
        Serial.print("0");
      }

      Serial.println(address, HEX);
      devicesFound++;
    }
  }

  if (devicesFound == 0) {
    Serial.println("No I2C device found.");
  }

  Serial.println("Scan complete.");
  Serial.println();

  delay(3000);
}