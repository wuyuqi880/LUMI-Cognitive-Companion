#include <Arduino.h>

void setup() {
  Serial.begin(115200);
  delay(1000);
  Serial.println("LUMI Hardware Test");
  Serial.printf("Chip: %s\n", ESP.getChipModel());
  Serial.printf("Flash bytes: %u\n", (unsigned)ESP.getFlashChipSize());
  Serial.printf("PSRAM available bytes: %u\n", (unsigned)ESP.getPsramSize());
  Serial.printf("Free heap bytes: %u\n", (unsigned)ESP.getFreeHeap());
  Serial.println("System Ready!");
}
void loop() {
  Serial.println("LUMI is alive!");
  delay(1000);
}