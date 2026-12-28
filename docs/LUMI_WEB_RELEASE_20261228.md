# LUMI website update, 2026-12-28

The owner asked for the new web version to replace the old one at the existing address, without a separate preview site.

## What is online

- Address: the existing Cloudflare Worker `muddy-pine-fbde`, static files only. Same settings as before: `/index.html` moves to `/`, unknown files answer 404, no bindings, no secrets.
- Content: `apps/mobile/dist`, 25 files, 102 MB, built from commit `fc7966c`.
- Uploaded at 19:33 local time as version `55f1d0cf-bc6e-4d5e-af34-25ec336f7a78`. The version before it is `adf53c7b-e830-4d1f-86a7-b8562d7c37cc`.
- Uploaded with Cloudflare's own tool, signed in by the owner for this one upload and signed out afterwards. Nothing else in the account was changed. The sync database, the push service and its keys were not touched.

## Fixed on the way

- Without a connection, LUMI did not open from a reminder (`/?tab=reminders`). The public address moves `/index.html` to `/`, and a browser refuses a moved answer when it opens a page. The published version had the same fault. The service worker now answers with the stored start page.

## Checks

- From old to new: a real Edge with an empty profile and phone settings used the published version (tasks, habits, water, a letter, a reminder, a photo cut out by the local models, a check-in, a stored push device). Then the same address served the new version. All 18 records and all settings were identical, the stored AI models were not downloaded again, and the old page could still save while the new one was getting ready.
- The first opening after an update still shows the old version while the new one is stored. The second opening shows the new one.
- Back to old: the earlier version opened again with all records.
- Online: all 25 files are byte-identical to the build. Ten pages opened at 390 and 1440 px without page errors and without sideways scrolling. `/` and `/?tab=reminders` open without a connection. The page contacts no other address.
- Web unit tests 22 of 22 and the web end-to-end test on this build.
- The files contain no keys, e-mail addresses, names or local paths.

## Limits

- Not checked on a real iPhone. The owner does that next.
- Reminders with LUMI closed were not tried again on a phone. Their code and the stored device entry did not change.
- For a few seconds during the upload, some new files answered 404. The check a minute later was clean.

## Going back

In the Cloudflare dashboard, open `muddy-pine-fbde`, Deployments, and roll back to `adf53c7b`. Records on the devices stay as they are.
