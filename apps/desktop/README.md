# LUMI Desktop

LUMI combines its cognitive companion workbench with a transparent desktop pet. The default desktop character uses KuroCat's original Classic Black skin and Canvas renderer, with its web interaction driver integrated into the Electron renderer. The original rabbit remains available in Style.

## Run on Windows

Requires Node.js and npm.

```powershell
cd apps/desktop
npm ci
npm run dev
```

Choose **Desktop pet** to show only the selected character on the desktop. KuroCat's renderer supplies its native animation and keyboard reactions; LUMI also forwards the Windows desktop cursor so the cat can follow the pointer beyond its small pet window. Double-click either desktop pet to open the LUMI workbench, or press Escape while the pet window is focused. In the workbench, **Movie mode** adds the glasses-and-popcorn state; this manual toggle works for an in-person demo with any video player.

## ESP32

Open Style → Connections → **Connect ESP32**, then choose the board's USB serial port. LUMI reads newline-delimited JSON at 115200 baud. The example firmware and wiring notes are in [`firmware/README.md`](firmware/README.md). The sample readings shown before connecting are marked as demo data.

The example uses an ESP32-WROOM, DHT22, an LDR voltage divider and a capacitive touch pad. Sensor pins and light calibration depend on the physical build and may need adjustment.

## Source and license

See [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for KuroCat attribution and its MIT license. The four earlier `xiaohei-*.png` assets are kept in the source tree but are not used for the Classic Black cat.

## Build checks

```powershell
npm run typecheck
npm run lint
npm run build
```
