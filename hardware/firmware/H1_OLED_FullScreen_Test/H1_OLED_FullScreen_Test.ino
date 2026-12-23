#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define OLED_ADDRESS 0x3C

Adafruit_SSD1306 display(128, 64, &Wire, -1);

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS)) {
    Serial.println("Display initialization failed");

    while (true) {
      delay(1000);
    }
  }

  Serial.println("Full-screen test started");
}

void loop() {
  display.clearDisplay();
  display.fillScreen(SSD1306_WHITE);
  display.display();
  Serial.println("Screen should be white");
  delay(2000);

  display.clearDisplay();
  display.display();
  Serial.println("Screen should be black");
  delay(2000);
}