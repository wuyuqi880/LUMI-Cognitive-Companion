# LUMI mobile plan (M1-M4)

Recovered from the previously agreed LUMI mobile discussion, 2026-12-26. Implement in the existing repository, without replacing the desktop app.

- M1: Mobile PWA with an independent responsive mobile layout; free Cloudflare Pages hosting as the intended deployment route. iPhone Safari Add to Home Screen, no App Store.
- M2: Offline photo capture and life logging, automatic on-device AI background removal/classification and local IndexedDB storage.
- M3: Two-way mobile/desktop sync; local-first, optional encrypted sync, Supabase free tier as planned. Offline records remain local until connected; cloud sync can be disabled.
- M4: Mobile notifications and cross-device interaction.

Desktop remains the study/work/focus/intelligent reminder experience. Mobile focuses on quick photo and life capture. Preserve data, privacy controls, cognitive core, existing UI themes, and current desktop build. Do not provision paid services, expose private data, or publish without required authorization. If credentials, hosting configuration or live testing are unavailable, finish what can be implemented locally, test it and clearly identify the remaining blocker.