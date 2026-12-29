# Managed AI service — deployment and acceptance

Base: `feat/voice-conversation-context`, commit `2be1bcbc`. Existing production is static-only. This branch adds an opt-in, quota-limited managed service; do not deploy until provider access and event rules permit.

## Privacy and limits
- User-approved public text only, single-turn requests; local task commands, memories, calendar and task records are not sent. The routing heuristics cannot guarantee anonymity; never enter identifying data.
- Live requires consent for each call. The Worker requests a single-use, short-lived Google token whose setup is constrained to the chosen approved voice; it does not return the provider key. The client ends calls at three minutes. Provider enforcement must be verified against the live API.
- UTC daily limits: 20 text requests and 3 Live tokens per IP; 200 text requests and 20 Live tokens globally, plus 5 requests per minute per IP. Shared IPs share limits. Failed attempts count. No automatic paid upgrade or retry. The Durable Object stores a day-specific HMAC of the IP, not the address, and clears data after 48 hours.
- The default is disabled; private tasks continue offline. Existing personal keys remain optional. Public text does not carry history. Voice previews use local voice without a personal key.
- No secret in the client, Git, build variables, logs, or Devpost.

## Release steps (authorized operator)
1. Verify Google model availability and project quota/billing. Use a dedicated restricted API key, not a personal account's existing production key. Use a dedicated random quota HMAC secret.
2. Build from apps/mobile with npm run build. Run npm test; run desktop typecheck and cognitive tests. Validate Worker bundle with Wrangler dry-run before deployment.
3. With Cloudflare authenticated, configure `GEMINI_API_KEY` and `QUOTA_SECRET` as encrypted Worker Secrets, not ordinary variables. Do not reveal the secret in chat or logs. Enable `AI_ENABLED=true` only after configuration. Existing production Worker name is `muddy-pine-fbde`; preserve its domain and deployment rollback.
4. Test on an incognito guest session: general chat with consent, task preview/confirm local, deny consent, quota behavior, offline fallback, actual Live mic and audio playback, three-minute termination, no API key visible in browser network. Verify Windows and physical phone, and keep the previous deployment available for rollback.
5. Publish only after successful actual provider test and any required competition authorization.

Mock-based tests do not validate Gemini model eligibility, token protocol or physical microphone. No actual provider traffic was sent while implementing.
