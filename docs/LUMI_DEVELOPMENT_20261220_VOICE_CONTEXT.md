# LUMI development record — 20 December 2026

## Integrated voice, conversation and context-aware reminders

Branch: feat/voice-conversation-context. Base: 0afbf58. Local development only; no push.

- Explicit microphone activation, live listening state, automatic end-of-speech detection, cancel and timeout.
- Offline multilingual transcription (whisper.cpp + Whisper base), audio duration, detected language and input level.
- Local general conversation (llama.cpp + Qwen2.5-1.5B-Instruct), limited recent conversation context.
- Deterministic task intent, date/time and multiple-task parsing; missing details trigger follow-up questions.
- Clear voice task requests can be saved automatically; text requests use preview/confirmation; undo, duplicate protection and confirmation for edits.
- Reminder time extraction, Fuzzy/Rule priority and workload reasoning, quiet hours, timed focus sessions, urgent silent alerts, persisted explanation and delivery receipt.
- Windows local voice response, Chat/Settings controls and companion state linkage.
- Reproducible pinned local model installation script; model files, temporary audio and local SQLite data excluded from Git.

## Verification

- ESLint --quiet: pass.
- TypeScript and production renderer/main build: pass.
- Cognitive automated suite: 38/38 pass.
- Isolated Electron end-to-end test using a synthetic English microphone recording: automatic stop, real local transcription, task created and visible in Tasks; local model returned a response.
- Responsive Chat checks: 876 × 595 and 1442 × 914 viewports, input and controls inside window.
- Actual scheduler test in an isolated SQLite profile: urgent deadline during focus delivered a silent reminder, persisted context trace, subsequent delivery suppressed.
- Windows speech synthesis invoked successfully without reported error; audible speaker quality and real-person microphone recognition still require manual acceptance.
- Existing user task database was not used for synthetic tests.

## Remaining work

Full English NLU evaluation corpus and baseline comparison, broader multilingual coverage, manual voice/UX acceptance, physical environment integration (if required by project scope), packaging and report evidence. The lightweight local model is not intended to perform unrestricted system actions or replace the interpretable cognitive decision engine.
