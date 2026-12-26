# PromptForge Studio

A prompt-to-app builder that runs entirely in the browser. Describe an app idea in plain English, such as "a habit tracker with streaks and dark mode", "a split-bill tip calculator", "a flashcard quiz app", "a budget planner", "a Pomodoro study timer", or "a recipe scaler", and PromptForge parses it into a structured app spec and generates a real, working, interactive single-file HTML/CSS/JS web app in a live sandboxed preview.

**Live Demo:** [https://clayfolks.github.io/promptforge-studio/](https://clayfolks.github.io/promptforge-studio/)

## Free vs. Pro

The studio is free for its starter features (about 25% of the features). Pro unlocks the rest with a ClayFolks license key.

**Free for everyone:**

- 3 starter archetypes: Habit Tracker, Split-Bill Tip Calculator, and Pomodoro Study Timer
- Live interactive preview with Desktop / Mobile viewport toggle
- Parsed spec inspector (app type, matched keywords, widgets, data fields, actions, theme palette)
- 14 curated example prompts

**Pro unlocks:**

- All 14 app archetypes (adds Flashcard Quiz, Budget Planner, Recipe Scaler, To-Do List, Water Tracker, Unit Converter, Quick Notes, Event Countdown, Workout Log, Mood Journal, and Random Picker & Dice)
- Theme and component customizer (dark/light, 6 accent palettes, typography, corner radius, density, layout, component toggles)
- Standalone `.html` export and installable PWA bundle (`.zip`)
- Copy source, source viewer, and spec JSON download
- Saved projects library
- Bring-your-own AI API key mode

- [$4.99 PromptForge Studio Pro License](https://payhip.com/b/No3yT)
- [$24.99 ClayFolks Bundle 2 (10 New Apps)](https://payhip.com/b/SZ2GI)
- [$29.99 ClayFolks All-Access Pass](https://payhip.com/b/DQT94)

To activate, click **Unlock Pro** in the top bar and paste the license key from your Payhip download. A PromptForge Studio key (`CF-PFS-…`) or an All-Access Pass key (`CF-ALL-…`) unlocks Pro. The key is checked on your device, and Pro stays unlocked in that browser until you click **Clear / Lock**.

## Key Features

- **Prompt composer:** Type an idea or click an example. The offline deterministic engine scores keywords against 14 app archetypes, detects titles ("called Memo Pad"), and picks up theme hints such as "dark mode", color names, and font styles.
- **Parsed spec inspector:** See the chosen app type, match confidence, matched keywords, runner-up archetypes, widgets, data fields, actions, and theme palette, plus the raw spec JSON.
- **Live split-screen preview:** The generated app runs in a sandboxed iframe and is fully interactive: check off habits, change tips, flip flashcards, run timers, and more. Switch between Desktop and a 390 px Mobile viewport.
- **Theme and layout customizer:** Dark/light mode, accent palette, font, corner radius, density, stacked or two-column layout, custom title, and per-component toggles, all applied to the preview instantly.
- **Export:** Download the generated app as a standalone `.html` file that works offline by double-clicking, or as a PWA bundle with manifest, icon, and service worker. Copy the source or download the spec JSON.
- **Saved projects:** Keep generated apps in a local library and reopen them later.
- **Optional AI mode:** Add your own OpenAI-compatible endpoint and key. The key is stored only in your browser's localStorage and sent only to the endpoint you enter. If the AI call fails, the offline engine takes over.
- **Offline-ready PWA:** Installable and works offline.

## Screenshots

| Studio with live preview | Mobile viewport preview |
| --- | --- |
| ![PromptForge Studio with a generated habit tracker in the live preview](docs/screenshots/studio.png) | ![Split-bill tip calculator in the mobile viewport](docs/screenshots/mobile-preview.png) |

| Pro customizer | Unlock Pro |
| --- | --- |
| ![Budget planner customized with light mode, sunset palette, and serif font](docs/screenshots/pro-customizer.png) | ![Unlock Pro modal](docs/screenshots/unlock-modal.png) |

| Mobile layout |
| --- |
| <img src="docs/screenshots/mobile.png" alt="PromptForge Studio on a phone-sized screen" width="320"> |

## Stack and Project Structure

- `web/`: Zero-build plain HTML, CSS, and ES-module JavaScript PWA with relative paths, `manifest.webmanifest`, offline `sw.js`, and `js/pro-gate.js` license unlock.
- `web/js/engine.js`: Shared prompt-to-spec parser and standalone HTML generator (no DOM dependency).
- `data/`: Canonical JSON catalog (`archetypes.json`: 14 archetypes, theme palettes, fonts, example prompts), synced to `web/data/` and `mobile/data/` via `npm run sync`.
- `api/`: Zero-dependency Node.js RESTful API (`/api/health`, `/api/archetypes`, `/api/archetypes/:id`, `/api/themes`, `/api/examples`, `/api/catalog`, `POST /api/parse`, `POST /api/generate`) that also serves `/web`.
- `mobile/`: React Native (Expo) companion with Build, Archetypes, Spec, and Pro tabs, sharing the same engine and JSON catalog.
- `tests/`: Node built-in test runner suite covering the engine, generated app runtime syntax, REST API, data sync, PWA/manifest checks, Pro license validation (synthetic test keys only), and credit rules.

## Running Locally

### 1. Web app and REST API
```bash
npm test
npm start
# Open http://localhost:3000
```

### 2. Parse and generate via the REST API
```bash
curl -X POST http://localhost:3000/api/parse \
  -H "Content-Type: application/json" \
  -d '{"prompt":"a habit tracker with streaks and dark mode"}'

curl -X POST "http://localhost:3000/api/generate?format=html" \
  -H "Content-Type: application/json" \
  -d '{"prompt":"a budget planner","theme":{"mode":"light","palette":"sunset"}}' > budget.html
```

### 3. Sync canonical data
```bash
npm run sync
```

### 4. React Native (Expo) mobile app
```bash
cd mobile
npm install
npm start
```

## License

MIT License. Copyright (c) 2026 ClayFolks. See [LICENSE](LICENSE) for details.
