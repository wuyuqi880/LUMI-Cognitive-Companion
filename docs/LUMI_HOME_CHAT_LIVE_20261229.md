# LUMI Home, chat and Live - development log, started 2026-12-29

## 中文概要

首页改成一打开就能看到聊天，两套皮肤一起改。通话按钮改名叫 Live，通话时中间是一颗会跟着声音动的玻璃球。三个桌宠重新画得更细。原来的功能都在，保存的数据没有改格式。

- 从 `test/web-pet-and-reminders` 的 `405fe36` 开始，在新分支 `feat/home-chat-redesign` 上做。main 和网站都没有动。
- 测试只用编出来的任务和假的通话服务器，没有打开真实用户资料，也没有用真的云端钥匙。
- 样子以 2026-12-29 选定的“第 2 种布局，居中”为准。

## Part 1 - Windows

### What changed

**Home.** The chat with the companion comes first, in the middle, without a box around it: companion, question, message bar, three suggestions. Eight quick entries follow in one strip (new task, focus, water, journal, photo, reminder, smart plan, insights), then the cards of the day.

- At rest and while talking the block has the same height, so the quick entries and cards never jump. When a talk begins, the companion moves beside the words.
- A task that LUMI prepared shows as one short slip; the Chat page keeps the full table. The buttons say what they do: **Save task** and **Not now** instead of Confirm and Cancel.
- Cards no longer wear the same frame. Lace is kept for the line under the window header and for Today's Focus. Tasks from earlier days wait in one line that opens. Upcoming has one line through the middle of its dots.
- From 1520 pixels on, the cards stand in four columns.
- The column on the right is gone. **Switch** under the companion opens companions and keyboards, **Companion on Home** in Settings hides the companion, and dragging it onto the desktop still works.

**Live.** One talk belongs to the window, not to a page.

- The round button at the end of an empty message bar starts it, on Home, on the Chat page and in the small box beside the desktop pet. It asks before the microphone opens. If Live cannot start, it says why and leads to the setting.
- The talk goes on between Home and Chat. It ends when no page shows it, after three minutes, when Smart Mode is switched off, and when the window is closed, also if LUMI stays in the tray for reminders.
- New: mute, the time, what is happening (listening, thinking, speaking), and your last words with the answer under the ball.
- The ball is one small WebGL program written for LUMI, without a library. It follows the voice that is speaking. Without WebGL it is drawn in 2D; with reduced motion it stands still.

**Companions.** Mochi Cloud keeps its shape and colours and gains soft volume. Star Cat and the bunny are drawn again; the bunny is now called Moon Bunny. They do not change with the skin. With reduced motion they no longer bob.

**Desktop pet.** One click opens the small chat box, a double click opens the window. The small box is the one from before, with Live at the end of its message bar.

**Reminders.** One card to write a reminder, one list by day (Today, Tomorrow, then dates), the settings on the right.

### Files

- New: `assets/lumi-home.css`, `components/HomeSky.tsx`, `components/LiveOrb.tsx`, `live-talk.ts`, `shared/design/home-sky.ts`, `shared/design/live-orb.ts`, `tests/cognitive/live-ui-smoke.mjs`.
- Changed: `LumiWorkbench.tsx`, `LiveVoice.tsx`, `CompanionArt.tsx`, `KuroCat.tsx`, `Planner.tsx`, `Reminders.tsx`, `lumi-scene.js`, one line of `web-pet.js`, `conversation.ts` (wording only), the `lumi:live:start` handler in `main/index.ts`, shared catalog, dates, icons and one blue token.
- Not touched: rule engine, reminder policy, storage, encrypted sync, Gemini connection, voice models, hardware, `float-pet.js`, `sw.template.js`.
- One new local setting, `lumi-home-companion`. `lumi-companion-pane` is no longer read.

### Found and mended on the way, in commits of their own

1. An unsaved letter stayed visible under every other page. `.l3-page-box` sets `display:flex`, which wins over `hidden`. The letter itself was never lost.
2. The chat asked to "select Confirm to save" while its button says Save task. The questions now match the buttons, and typing or saying "save task" or "not now" works.

### Checks, on Linux

- Type check of both halves, 145 of 145 logic tests (three new) with the Node 24 inside Electron, web unit tests 27 of 27.
- The Live test drives a whole talk against a stand-in for the Gemini server: consent, words, voice, thinking, mute, interruption, moving between pages, end, three minutes, a server that is not there, the small box, and closing the window.
- Interface tests: 18 of 21 pass as they are. The other three stop at something this Linux machine does not have, and stop at the same place in `405fe36`: `pet-art` needs the Windows keyboard helper, `advanced` needs the local voice models, `design` meets a hover colour that is still changing. Copies of the last two without that one point pass to the end.
- Eleven of these tests were adjusted because they named parts of the old Home. What they check stayed.
- Home measured from 870 to 2560 pixels in both skins: nothing cut, nothing overlapping.

### Limits

- Live was tested with a pretend server and a pretend microphone. A real talk needs the owner's key and has to be tried on Windows.
- The desktop pet above other programs, transparency and the tray have to be looked at on Windows.
- Style rules for the old right column are still in the older style sheets. Nothing uses them.

### Going back

Everything is on `feat/home-chat-redesign`. `405fe36` is the version before it. No stored data changed format.
