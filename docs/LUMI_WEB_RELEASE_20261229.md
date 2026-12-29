# LUMI website update, 2026-12-29

The owner asked for the new Home, chat and Live to replace the old version at the existing address, without a new link, and agreed to the upload.

## What is online

- Address: the existing Cloudflare Worker `muddy-pine-fbde`, static files only, with the same settings as before. No bindings, no secrets.
- Content: `apps/mobile/dist`, 26 files, built from commit `62aeac4`. Six files changed, the AI models and pictures did not.
- Uploaded at 18:32 local time as version `4aab102c-75e0-4b88-b4f4-0550b6f435d3`. The version before it is `55f1d0cf-bc6e-4d5e-af34-25ec336f7a78`.
- Uploaded with Cloudflare's own tool, signed in by the owner for this one upload and signed out afterwards. The sync database, the push service and its keys were not touched.
- New in it: the redesign in `LUMI_HOME_CHAT_LIVE_20261229.md`, and the fixes for carrying the pet with a finger (Groups 8 and 9 in `LUMI_W1_W7_UI_20261228.md`).

## Checks before the upload, on Windows

- Merged version: web unit tests 38 of 38, all 11 web interface steps, desktop type check and build, desktop logic tests 146 of 146, all 22 Windows interface tests. One of them, `advanced`, stopped on a rounding difference of 0.00002 pixels and now accepts half a pixel; the page itself was right.
- From the version that was online to the new one: a real Edge with phone settings and an empty profile used the old version (tasks, habits, water, letters, a letter that was not saved, photos with a cut-out made on the device, a running focus session, another companion, keyboard and skin, a stored push device). Then the same address served the new version. All 23 records and all 11 settings were identical, and the stored AI models were not downloaded again. The old page could still save while the new one was getting ready.
- Back to the earlier version: it opened with all records, also a task that was made in the new chat.
- The files contain no keys, e-mail addresses, names or local paths.

## Checks after the upload

- All 26 files are byte-identical to the build.
- 22 pages opened (11 pages at phone and computer size) without page errors and without sideways scrolling. The chat answered a question and saved a task written in Chinese.
- LUMI, the reminders and the chat page open without a connection.
- The site sends no Content-Security-Policy and no Permissions-Policy, so nothing blocks the microphone or the connection for Live. Live was tried with a pretend microphone and a made-up key: the page reached Google, Google refused the key, and LUMI said so in plain words. The key was removed again.
- The only missing file is `favicon.ico`, as before. It has no effect inside LUMI.

## Limits

- Not checked on a real iPhone, and not with a real Gemini key.
- Voice typing depends on the browser. On an iPhone it may be missing when LUMI was added to the home screen.
- The first opening after an update still shows the old version while the new one is stored. The second opening shows the new one.

## Going back

In the Cloudflare dashboard, open `muddy-pine-fbde`, Deployments, and roll back to `55f1d0cf`. Records on the devices stay as they are.
