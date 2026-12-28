# LUMI M4 — optional background mobile reminders (2026-12-28)

## Implementation and scope
- Existing M1–M4 definitions remain in LUMI_MOBILE_PLAN_20261226.md; this is an M4 continuation, not a replacement roadmap.
- Opt-in Web Push scheduling in mobile Settings, independent of encrypted sync. No reminder titles, notes, photos, passphrase, or plaintext journal content are sent by this feature. The user's own Supabase project receives authenticated owner/device IDs, endpoint and due-time metadata. Timing and endpoint are not end-to-end encrypted from the service operator.
- Generic push with no payload; the service worker shows a visible notification. Existing foreground reminders remain intact; duplicate delivery, network/OS delay, an in-flight cancellation race, or missed notifications are possible.
- Rolling 30-day schedule, at most 128 unique times per device, five devices per account. A changed desktop record only changes a closed phone's queued schedule after the phone reconnects/syncs; no background decryption. Account access token is session-only. Disable removes queued jobs and unsubscribes; disconnecting ordinary sync does not cancel already registered push jobs.
- Queue schema is separate from existing lumi_sync. Private tables have RLS and revoked client grants; authenticated RPCs only access the caller's devices. Dispatcher-only RPCs use service-role rights. Allowed HTTPS push hosts, no redirects, VAPID ES256, authenticated cron token, retry and expiration handling.
- Existing user data, unrelated untracked files and cloud deployment were not changed. No new secrets generated or uploaded. No Git push or paid services.

## Local verification
- Windows repo D:\LUMI, base c3b712d; previous B7/B8 and batch 3/4 local acceptance commits preserved.
- apps/mobile: npm test — 16 passed, 0 failed (including six new push tests); simulated browser/REST, generated ephemeral VAPID key for signature verification, tamper, schedule preservation, account scope and opt-out.
- npm run build — passed; dist/sw.js syntax check passed; git diff --check passed. Existing Node module-type warnings unchanged.
- Not tested: real PostgreSQL migration, Deno/Supabase Edge gateway, actual APNs/FCM delivery, iPhone/Android locked device. No postgres/psql/docker/Deno CLI found on Windows. M4 must not be marked fully accepted.

## Deployment steps (owner approval required)
1. Review and run apps/mobile/supabase/push-schema.sql in the existing owner Supabase SQL Editor. New schema only; no changes to existing sync table. Verify grants and account isolation against two synthetic users before real data.
2. From D:\LUMI\apps\mobile, run: node supabase/scripts/generate-push-keys.mjs "$env:LOCALAPPDATA\LUMI-Push-Secrets.json". Store in a password manager; never commit/share private JWK or cron token. The script refuses to overwrite existing output. On Windows ensure owner-only access; securely remove the temporary copy after configuring secrets.
3. Insert the generated PUBLIC key in lumi_push.config (singleton=true), using INSERT INTO lumi_push.config(singleton,public_key) VALUES(true,'PUBLIC_KEY'); do not replace an existing key without a subscription migration.
4. Configure Edge secrets in the owner project: LUMI_VAPID_PUBLIC_KEY, LUMI_VAPID_PRIVATE_JWK, LUMI_PUSH_CRON_TOKEN and LUMI_VAPID_SUBJECT (mailto:your-valid-contact@example.com). Use secret manager/dashboard, not committed config. Supabase provides project backend credentials to its function environment.
5. From apps/mobile, authenticate Supabase CLI locally as owner and deploy only lumi-push: npx supabase functions deploy lumi-push --project-ref YOUR_PROJECT_REF --no-verify-jwt. Gateway JWT checking is disabled deliberately; the internal cron token is mandatory and checked by the function. Verify missing token returns 401, and a valid token can claim an empty queue. Never expose service credentials in client.
6. In Vault create lumi_push_project_url and lumi_push_cron_token; use the exact same secret as deployment. Only with owner approval run push-cron.sql. This schedules once per minute; review free plan quotas and possible service usage before enabling. Stop by cron.unschedule('lumi-push-dispatch'); do not remove existing sync data.
7. Rebuild and upload ONLY apps/mobile/dist to the existing Cloudflare static Worker through owner-approved deployment. Do not upload the repo, env, secrets, private records or backups. Test the new HTTPS site and service worker version.
8. On supported iOS/iPadOS 16.4+ install on Home Screen, open the installed app, create synthetic reminder, explicitly enable Background reminders with account credentials and allow notifications. Close/lock phone. Confirm actual delivery, cancellation/snooze, two-device sync then refresh, and opt-out. Repeat on Android if available. Test with disposable records only and record actual results.
