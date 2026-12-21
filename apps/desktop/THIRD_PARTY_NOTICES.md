# Third-party notices

## KuroCat

LUMI bundles and uses the original KuroCat web renderer, skin specification, and interaction driver from [chanke17/KuroCat](https://github.com/chanke17/KuroCat), commit `202bcc396da0ec8145b4658adb415671a2fb25a5`: `src/renderer/public/kurocat/pet/renderer.js`, `spec.js`, and `web-pet.js`. LUMI retains the upstream Classic Black preset internally to drive the original keyboard and paw-motion state. The visible LUMI companions and keyboard themes are original artwork in `lumi-scene.js` rather than the upstream character graphics. The bundled `web-pet.js` resolves skin presets locally, adapts the interaction driver to the new artwork, and gates keyboard reactions through the user's Follow typing preference. The pet works offline. KuroCat is licensed under the MIT License:

```text
MIT License

Copyright (c) 2026 chanke17

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```