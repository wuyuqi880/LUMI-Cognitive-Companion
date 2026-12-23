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
| AI Conversation | Pretrained LLM API |
| Hardware Controller | ESP32-WROOM |
| Firmware | Arduino C++ |
| Device Communication | USB Serial |

---

## Development Progress

**24 November 2026** - Built the initial Electron desktop prototype with an interactive 2D LUMI character, six expressions, five colour themes, and Chat, Tasks, Reasoning, and Style interfaces. Added a desktop pet view and locally saved theme preferences.

**6 December 2026** - Integrated the original [chanke17/KuroCat](https://github.com/chanke17/KuroCat) Canvas renderer and Classic Black skin as LUMI's default desktop pet, while keeping the rabbit selectable. Added double-click workbench access, a manually demonstrable movie-watching pose, an ESP32 USB serial sensor/touch bridge, example ESP32 firmware, environment explanations, and third-party license attribution. See [desktop run and demo instructions](apps/desktop/README.md).

**7 December 2026** - Kept the LUMI window above other windows in both desktop-pet and workbench modes. Updated the desktop pet's global keyboard activity hook so it can react while another application is focused, fixed compatibility with the .NET runtime bundled with Windows PowerShell, and added hook startup diagnostics. TypeScript checks and the Electron production build pass; global keyboard behavior still needs a manual runtime check. Next: repair and verify movie mode.

**13 December 2026** - Enhanced natural language and voice interaction with local speech recognition, contextual conversation, task management, and optional cloud-assisted dialogue. Integrated explainable task prioritisation and context-aware reminders.

**17 December 2026** - Conducted systematic evaluation of natural language understanding, reminder decision-making, privacy routing, and system reliability. Added automated regression tests and documented experimental results.

**19 December 2026** - Implemented privacy and data management features, including encrypted local storage, conversation history management, data export, backup, and recovery.

**20 December 2026** - Redesigned the desktop companion with three characters and three interchangeable keyboards. Improved typing interaction, window resizing, edge docking, quick chat, task creation, and responsive calendar layouts. Passed 91 cognitive regression tests, 4 window geometry tests, and additional desktop interaction tests.

[View desktop application source](apps/desktop).
