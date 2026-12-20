# LUMI

**An Interactive, Context-Aware AI Cognitive Companion**

*Bringing together desktop intelligence, physical interaction, and cognitive reasoning.*

| Item | Details |
|---|---|
| Platform | Windows Desktop + ESP32 Physical Pet |
| Course | SCSE3103-04 Cognitive Computing |
| Institution | Universiti Teknologi Malaysia (UTM) |
| Team Members | WU YUQI, BAO YILIN |

---


## About LUMI

LUMI is an interactive AI cognitive companion that combines a Windows desktop application with a self-built physical pet.

We are developing LUMI to support everyday activities through natural conversation, task management, intelligent reminders, and context-aware recommendations. Alongside these practical functions, the companion responds through animated expressions, touch interactions, movement, and sounds to create a more engaging experience.

Our goal is to explore how cognitive computing can help an interactive companion interpret information, reason about different situations, and provide understandable recommendations.

## Contents

- [About LUMI](#about-lumi)
- [What We're Building](#what-were-building)
- [Cognitive Computing Approach](#cognitive-computing-approach)
- [Proposed System Architecture](#proposed-system-architecture)
- [Technology Stack](#technology-stack)

## What We're Building

### Desktop Companion

The Windows application will include:

- An animated 2D desktop pet with interactive expressions and responses.
- Natural-language conversation using a pretrained language model.
- Task creation, organisation, prioritisation, and reminders.
- Context-aware suggestions supported by cognitive reasoning.
- Clear explanations and user confirmation for important actions.

### Physical Companion

The ESP32-based physical pet will include:

- Environmental sensing for temperature, humidity, and light.
- Touch and motion-based interactions.
- Animated facial expressions on an OLED display.
- Buzzer sounds for feedback and notifications.
- USB Serial communication with the desktop application.

Together, these components will allow LUMI to connect software-based intelligence with physical interaction.

## Cognitive Computing Approach

LUMI will integrate three complementary cognitive computing methods.

**Knowledge Representation**

Structured information about tasks, deadlines, preferences, and environmental observations will support contextual understanding and decision-making.

**Rule-Based Reasoning**

Explicit rules will handle task constraints, reminder conditions, validation, and user confirmation.

**Fuzzy Logic**

Fuzzy inference will support task prioritisation and environmental assessment when conditions cannot be represented adequately by strict categories.

We plan to evaluate the cognitive reasoning components against simpler rule-based baselines, examining recommendation quality, explanation correctness, and system reliability.

## Proposed System Architecture

LUMI will connect its desktop and physical components through a shared interaction workflow:

**User Input & Sensor Data → Context Processing → Cognitive Reasoning → Response & Interaction**

The desktop application will manage conversations, tasks, local data, and reasoning processes. The ESP32 will collect sensor readings and handle physical interactions, communicating with the desktop through USB Serial.

## Technology Stack

| Component | Planned Technology |
|---|---|
| Desktop Application | Electron, React, Vite, TypeScript |
| Application Core | Node.js |
| Local Data Storage | SQLite |
| Cognitive Reasoning | Knowledge Representation, Rule-Based Reasoning, Fuzzy Logic |
| AI Conversation | Local Qwen2.5 + llama.cpp, rule-based task interpretation |
| Hardware Controller | ESP32-WROOM |
| Firmware | Arduino C++ |
| Device Communication | USB Serial |

---

## Development Progress

**24 November 2026** - Built the initial Electron desktop prototype with an interactive 2D LUMI character, six expressions, five colour themes, and Chat, Tasks, Reasoning, and Style interfaces. Added a desktop pet view and locally saved theme preferences.

**6 December 2026** - Integrated the original [chanke17/KuroCat](https://github.com/chanke17/KuroCat) Canvas renderer and Classic Black skin as LUMI's default desktop pet, while keeping the rabbit selectable. Added double-click workbench access, a manually demonstrable movie-watching pose, an ESP32 USB serial sensor/touch bridge, example ESP32 firmware, environment explanations, and third-party license attribution. See [desktop run and demo instructions](apps/desktop/README.md).

**7 December 2026** - Kept the LUMI window above other windows in both desktop-pet and workbench modes. Updated the desktop pet's global keyboard activity hook so it can react while another application is focused, fixed compatibility with the .NET runtime bundled with Windows PowerShell, and added hook startup diagnostics. TypeScript checks and the Electron production build pass; global keyboard behavior still needs a manual runtime check. Next: repair and verify movie mode.

[View desktop application source](apps/desktop).

### Local voice and conversation development

The desktop prototype includes explicit microphone capture with silence-based endpoint detection, local Whisper speech recognition, a local Qwen2.5-1.5B chat model, deterministic date/intent extraction, task preview and confirmation, and context-aware reminder decisions. An explicit and complete voice creation command may be saved automatically when the user enables that mode. Ambiguous commands require clarification. Task updates and completion require confirmation. LLM chat is isolated from task mutations. Audio is processed on the device and temporary WAV files are removed after transcription. The user can disable automatic voice creation in Style & Settings.

On Windows x64, run these commands from the repository's `apps/desktop` directory:

```powershell
npm install
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/setup-local-models.ps1
npm run dev
````

The setup script verifies pinned downloads and installs the models in `.lumi-local-dev` (excluded from Git). The local downloads require approximately 1.3 GB, plus runtime files. `-VoiceOnly` installs only Whisper. To use a separate directory, set `LUMI_LOCAL_MODELS_DIR` before launching the app. The models work offline after installation. Windows speech synthesis requires the corresponding installed language voice. No cloud key is required. English task commands are the primary tested scope; basic Mandarin dates and task commands are supported. Other utterances may require clarification or typed input.

Examples:

- Remind me to review my report tomorrow at 5 PM.
- Add a task to study tomorrow at 5 PM, very important, remind me two hours before.
- Reschedule review my report to Friday at 4 PM.
- Show my tasks today.
- Start focus for 25 minutes.

Run `npm run test:cognitive` for the cognitive, language parsing, confirmation, voice encoding and reminder-policy tests. The local language and speech model installation is separate from the source repository. See [whisper.cpp](https://github.com/ggml-org/whisper.cpp), [llama.cpp](https://github.com/ggml-org/llama.cpp), [Qwen2.5-1.5B-Instruct-GGUF](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF) and [chrono-node](https://github.com/wanasit/chrono) for upstream model/tool provenance.
