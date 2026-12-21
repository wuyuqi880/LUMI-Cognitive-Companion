# LUMI Desktop

LUMI combines its cognitive companion workbench with a transparent desktop pet. LUMI uses original matte, 2.5D Canvas character artwork with the existing KuroCat keyboard, paw-motion and interaction engine. In **Characters**, choose any of three companions (Bunny Bot, Star Cat, Mochi Cloud) and three keyboards (Lavender Cream, Matcha Milk, Midnight Blue) independently. Preferences are retained locally.

## Run on Windows

Requires Node.js and npm.

```powershell
cd apps/desktop
npm ci
npm run dev
```

Choose **Desktop pet** to show the selected character and keyboard on the desktop. The local Windows keyboard activity helper reacts to physical scan codes even while another window is focused; focused pet input uses DOM keyboard events. **Follow typing** in Characters or the pet's right-click menu enables or disables this behavior. It is enabled by default, only runs in desktop-pet mode, and does not save or upload typed text. Click the character, use **Open LUMI**, use the right-click menu, or press Escape while the pet window is focused to return to the workbench. **Movie mode** adds glasses and popcorn to the desktop pet.

## ESP32

Open Style → Connections → **Connect ESP32**, then choose the board's USB serial port. LUMI reads newline-delimited JSON at 115200 baud. The example firmware and wiring notes are in [`firmware/README.md`](firmware/README.md). The sample readings shown before connecting are marked as demo data.

The example uses an ESP32-WROOM, DHT22, an LDR voltage divider and a capacitive touch pad. Sensor pins and light calibration depend on the physical build and may need adjustment.

## Source and license

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for KuroCat attribution and its MIT license. LUMI's current visual layer is `src/renderer/public/kurocat/pet/lumi-scene.js`; it reuses the bundled KuroCat interaction state rather than the original character drawing.

## Build checks

```powershell
npm run typecheck
npm run lint
npm run build
npm run test:cognitive
node tests/cognitive/interaction-ui-smoke.mjs
node tests/cognitive/pet-art-smoke.mjs
```