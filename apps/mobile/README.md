# LUMI Mobile
Local-first PWA in the existing LUMI repository. The desktop application remains independent at ../desktop.

## Build and test
Install the existing desktop dependencies and mobile dependencies with npm ci, then run npm run build inside apps/mobile. The build uses the desktop Vite installation and shared image models. Models are copied into dist/models; the large vision model is split into 20 MiB pieces. Do not commit dist, node_modules or .cache. Serve dist at an HTTPS origin (localhost is suitable for local tests). Cloudflare Pages is the originally agreed free-hosting route; no deployment has been performed.
- npm test: encryption, record merge and mocked two-client REST tests.
- Electron mobile smoke: run tests/mobile-smoke.cjs with the desktop Electron executable. Real-photo fixture smoke: tests/food-smoke.cjs (requires the two local sample JPEGs).
- On an iPhone, use Safari's Add to Home Screen after HTTPS deployment. Install, camera access and OS notification behavior require physical-device verification.
- In Settings, download offline AI models before relying on offline automatic classification/cutout. If a model cannot run, the original photo is retained as a scenery-style record with a fallback flag. Browser storage is device-local and may be evicted by the operating system; do not treat it as the only backup.

## Optional sync
No remote service is enabled by default. For a user-owned Supabase project, the user must expressly authorize setup, create an authenticated account, apply supabase/schema.sql, and use the same account and shared passphrase on both devices. Use only the public anon/publishable key, never a service-role key. Each record is encrypted locally before transmission (AES-GCM, PBKDF2-SHA256); record IDs and versions are visible to the service. Sync is manual, not a background daemon; disconnect clears session configuration and does not delete local records. Keep the passphrase safe; it cannot be recovered. The desktop hydration tracker, tasks, habits, and focus data are not bridged to mobile sync. The REST and SQL integration is not verified against a live Supabase instance.
 
## Notifications
Opt-in mobile notifications check due shared reminders while the app is running, using service-worker notifications where supported. Selecting a notification opens Reminders. The desktop receives imported shared reminders via native notifications while running. Background push with the PWA closed, OS scheduling and actual cross-device delivery need an HTTPS deployment, a configured push service and real-device tests. No background push service has been provisioned.
