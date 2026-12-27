# LUMI Mobile
Local-first PWA in the existing LUMI repository. The desktop application remains independent at ../desktop.

## Build and test
Install the existing desktop dependencies and mobile dependencies with npm ci, then run npm run build inside apps/mobile. The build uses the desktop Vite installation and shared image models. Models are copied into dist/models; the large vision model is split into 20 MiB pieces. Do not commit dist, node_modules or .cache. Serve dist at an HTTPS origin (localhost is suitable for local tests). Cloudflare Pages is the originally agreed free-hosting route; no deployment has been performed.
- npm test: encryption, record merge and mocked two-client REST tests.
- Electron mobile smoke: run tests/mobile-smoke.cjs with the desktop Electron executable. Real-photo fixture smoke: tests/food-smoke.cjs (requires the two local sample JPEGs).
- On an iPhone, use Safari's Add to Home Screen after HTTPS deployment. Install, camera access and OS notification behavior require physical-device verification.
- In Settings, download offline AI models before relying on offline automatic classification/cutout. If a model cannot run, the original photo is retained as a scenery-style record with a fallback flag. Browser storage is device-local and may be evicted by the operating system; do not treat it as the only backup.

## Optional sync
No remote service is enabled by default. For a user-owned Supabase project, the user must expressly authorize setup, create an authenticated account, apply supabase/schema.sql, and use the same account and shared passphrase on both devices. Use only the public anon/publishable key, never a service-role key. Each record is encrypted locally before transmission (AES-GCM, PBKDF2-SHA256); record IDs and versions are visible to the service. Manual sync is the default. Optional automatic sync runs while the app is open (including the desktop tray), retries transient errors and stops on conflict or disconnect. Credentials are held in session memory only. Keep the passphrase safe; it cannot be recovered. Tasks, habits, focus activity, water and Life records are bridged. Apply the current schema and upgrade both clients before connecting; compare-and-set rejects stale writes from updated clients (older clients use the legacy RPC). First-connect conflicts require an explicit choice. Mobile Settings provides local encrypted export and additive restore without overwriting existing records. The REST and SQL integration is not verified against a live Supabase instance.
 
## Notifications
Opt-in mobile notifications check due shared and task reminders while the app is running, using service-worker notifications where supported. Selecting a notification opens Reminders. The desktop receives imported shared reminders via native notifications while running. Background push with the PWA closed, OS scheduling and actual cross-device delivery need an HTTPS deployment, a configured push service and real-device tests. No background push service has been provisioned.

## Local memories and calendars
Use Life or Journal to export saved letters (PDF, PNG/ZIP), or the Original photos ZIP. Original photo files may contain camera/location metadata. In Settings, Device storage reports the browser estimate and offers an explicit persistence request; this is not a substitute for encrypted backups. ICS calendar import is local, preview-first, additive; recurrence is expanded for the selected range. Imported events can be removed from Timeline. No calendar provider authentication or closed-app push is enabled.
