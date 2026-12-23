#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_ADDRESS 0x3C

Adafruit_SSD1306 display(
  SCREEN_WIDTH,
  SCREEN_HEIGHT,
  &Wire,
  -1
);

void drawOpenEyes() {
  display.clearDisplay();

  // Left eye
  display.fillRoundRect(
    20, 16, 32, 32, 10,
    SSD1306_WHITE
  );

  // Right eye
  display.fillRoundRect(
    76, 16, 32, 32, 10,
    SSD1306_WHITE
  );

  display.display();
}

void drawClosedEyes() {
  display.clearDisplay();

  // Closed left eye
  display.fillRoundRect(
    20, 30, 32, 5, 2,
    SSD1306_WHITE
  );

  // Closed right eye
  display.fillRoundRect(
    76, 30, 32, 5, 2,
    SSD1306_WHITE
  );

  display.display();
}

void setup() {
  Serial.begin(115200);

  // SDA: GPIO 21, SCL: GPIO 22
  Wire.begin(21, 22);

  if (!display.begin(SSD1306_SWITCHCAPVCC, OLED_ADDRESS)) {
    Serial.println("OLED initialization failed!");

    while (true) {
      delay(1000);
    }
  }

  Serial.println("LUMI OLED ready!");
}

void loop() {
  // Keep eyes open for 2 seconds
  drawOpenEyes();
  delay(2000);

  // Blink
  drawClosedEyes();
  delay(150);
}