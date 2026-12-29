# LUMI Home, chat and Live - development log, started 2026-12-29

## 中文概要

首页改成一打开就能看到聊天，两套皮肤一起改，电脑版、手机版、网页版都做了。通话按钮改名叫 Live，通话时中间是一颗会跟着声音动的玻璃球。三个桌宠重新画得更细。原来的功能都在，保存的数据没有改格式。

- 从 `test/web-pet-and-reminders` 的 `405fe36` 开始，在新分支 `feat/home-chat-redesign` 上做。main 和网站都没有动。
- 手机和网页以前没有聊天。现在有了，用的是和电脑版同一套规则，写的字只留在这台设备上。Live 要先在设置里放自己的 Gemini 钥匙。
- 测试只用编出来的任务和假的通话服务器，没有打开真实用户资料，也没有用真的云端钥匙，也还没有在真手机上试过。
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

## Part 2 - Phone and web

### What changed

**Chat, for real.** The web app had no chat. It now has the same one as Windows, on the device itself.

- The conversation engine of Windows runs in the browser over the records of this device: it understands a task, shows what it understood, and saves only after **Save task**. Undo, move, finish, delete, reminders, focus sessions and questions about tasks work too. The promises are the same: a preview expires after 15 minutes, and a task that changed meanwhile is not overwritten.
- What is written there never leaves the device. General questions get the local answer. Only a Live talk uses the cloud.
- An answer about tasks is a short list; a row opens its task. While LUMI walks beside you as the floating pet, the Chat page shows no second one.
- The words live as long as the page is open and are not stored.
- If the browser cannot store something, LUMI says so and does not call it saved.

**Live.** The talk itself is the code from Windows, moved to `shared`. In a browser there is no main process, so the page speaks to Google directly.

- It needs the person's own Gemini key, entered in Settings, **Live talk**. The key stays in this browser. It is encrypted with a key that the browser does not hand out, not even to LUMI, and it is in no sync, no backup and no record, and no page shows it again. **Remove** deletes it.
- LUMI asks before every talk. A talk ends after three minutes, on another page, when the microphone is unplugged, and on a phone also when LUMI goes to the background. At most 20 talks a day, as on Windows.
- The screen stays on during a talk.

**Voice typing.** The microphone at the left end of the message bar writes down what is said, and nothing is sent until the person presses Send. This is a feature of the browser; some browsers send the sound to their maker for it, and LUMI says so before the first use. Browsers without it do not show the button. What the browser still hears after Send is dropped.

**Home and the tab bar.** The order of Windows: companion, question, message bar, suggestions, eight quick entries, then the day. The tab bar has five real places, with Chat in the middle. "More" is gone: Calendar, Focus and Reasoning have quick entries, Tasks opens from Today's Focus, Characters from **Switch**, Settings from the wheel in the header. On a wide window Home looks like Windows, side bar included.

**Reminders.** The same page as on Windows: one card to write a reminder, one list by day.

**While typing on a phone** the message bar stands on top of the keyboard and the tabs make room.

### Changed on Windows with it

- An answer about tasks is a short list instead of one long paragraph. A row opens its task. Home shows three rows and says how many more there are in Chat. The small box beside the desktop pet keeps the words it had.
- "Why is this my priority?" puts the most urgent task first and gives the reason in plain words ("Near deadline, high importance, small effort"). A row leads to the full reasoning. What is read aloud did not change.
- Several tasks in one sentence share the button **Save tasks**.
- More everyday Chinese is understood, on Windows and the web alike: the time before the request ("明天下午三点提醒我写报告"), plain questions ("今天要做什么", "明天有什么安排", "我应该先做什么", "为什么先做这个") and focus ("帮我专注25分钟", "结束专注"). Short words such as "好" and "不要" answer LUMI only while a task waits for an answer; at any other time they are just talk. Answers are still in English.
- Live opens the microphone before it calls the cloud, so a blocked microphone never costs a talk, and it says so when the microphone is unplugged.

### Files

- New, shared: `shared/live-talk.ts` (moved from the window), `shared/sound.ts`.
- New, Windows: `use-live.ts`, `components/ChatTasks.tsx`, `tests/cognitive/chat-ui-smoke.mjs`; `desktop-window.mjs` and `live-server.mjs` carry what the two chat tests have in common.
- New, web: `chat-engine.mjs`, `cloud-key.js`, `live.js`, `dictation.js`, `pages/chat.js`, `styles/home.css`, `tests/chat.test.mjs`.
- Changed, web: `app.js`, `ui.js`, `daily-tools.js`, `task-records.mjs` (reminders of a task can change alone), `pages/home.js`, `pages/reminders.js`, `pages/settings.js`, `styles/pages.css`, `tests/ui-smoke.mjs`.
- Changed, engine: `conversation.ts` adds a short `summary` and `tasks` to some answers, the full `text` is as before; `chat-routing.ts` keeps "为什么先做这个" away from the cloud; `gemini-live.ts` no longer needs Node.
- Not touched: rule engine, reminder policy, record format, encrypted sync, background reminders, hardware, `float-pet.js`, `sw.template.js`.
- New local settings in the browser: `lumi-live-voice`, `lumi-live-day` (how many talks today), `lumi-voice-language`, `lumi-voice-typing`; the key is in its own small database, `lumi-cloud-key`.

### Found and mended on the way

1. Words that the browser heard after Send came back into the empty message bar.
2. With companion growth turned off, its button on the web Home was gone, and with it the way to turn it on again.
3. On a phone, a jump to a card in Settings stopped with its title under the header.
4. The Journal test on Windows measured before a slow computer had drawn the scrolled page. It now waits for the next picture instead of a fixed time. The app was right.
5. On a phone, the Live screen could be pushed up over an empty strip, and on a short phone or one lying on its side End was below the edge. The ball now gives way, beside the words when the phone lies on its side, and nothing scrolls.
6. In a browser without voice typing, the text in the message bar stood too close to its round end.

### Checks, on Linux

- Phone and web: build, 38 of 38 unit tests (11 new, for the chat engine over records), and all 11 interface steps. `layout` looks at every page at eight sizes in both skins, 363 views. New are `chat` and `live`; `empty` now also walks from Home to every page and through its tools.
- `chat` saves, undoes and refuses a task, opens tasks from a list, asks why, fails to store on purpose, starts and ends a focus session, types on a pretend phone keyboard and with a pretend voice.
- `live` talks to a stand-in for the Gemini server: no key, a wrong key, consent, words, voice, thinking, mute, every way a talk ends, a blocked microphone, a server that is away, and End in sight at four phone sizes. It also reads what the browser stored and finds the key nowhere in plain text.
- Windows: type check of both halves, build, 146 of 146 logic tests, 19 of 22 interface tests (one new, `chat-ui-smoke`). `pet-art`, `advanced` and `design` stop at the same places as in Part 1, for the same reasons. Copies of the last two without that one point pass to the end; on this machine without a graphics card the resting pet needs a longer wait before it is measured.
- The pages were compared side by side with the pictures approved on 2026-12-29, in both skins.
- The built pages were also opened in WebKit 2.52, the engine of Safari, at phone and computer size in both skins: all eleven pages, a talk that saves a task, the locked key and a pretend Live talk, without an error.

### Limits

- Not tried on a real phone. The phone keyboard, voice typing and the microphone were imitated.
- Live was not tried with a real key. A talk on the web uses the quota and the prices of the owner's own Google account.
- iPhones offer voice typing in Safari; an app added to the home screen may not. LUMI then says so, and the microphone on the phone's own keyboard still works.
- The written chat on the web has no language model. It understands tasks, reminders, focus and questions about them.
- The public website still shows the version before this one. It changes only with a new release.

### Going back

Everything is on `feat/home-chat-redesign`. `405fe36` is the version before it. No stored data changed format.
