# Third-party notices

## KuroCat

LUMI bundles and uses the original KuroCat web renderer, skin specification, and interaction driver from [chanke17/KuroCat](https://github.com/chanke17/KuroCat), commit `202bcc396da0ec8145b4658adb415671a2fb25a5`: `src/renderer/public/kurocat/pet/renderer.js`, `spec.js`, and `web-pet.js`. LUMI uses KuroCat's built-in Classic Black preset as its default character. The bundled `web-pet.js` changes the remote skin-list fetch to resolve the project's built-in presets locally, so the pet also works offline. KuroCat is licensed under the MIT License:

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
