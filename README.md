# Domino

**Field reports in, cascade predictions out, shared device-to-device with no internet.**

When the power goes, everything else falls like dominoes. Domino lets council staff, utility crews and volunteer responders report what is working and what isn't from a tablet. It predicts what fails next and when, and shares that picture between devices with no internet, grid power or mobile signal. A control-room dashboard shows the whole town, its single points of failure and what to fix first.

Built at SpyHack 2026 by team CrackedEngineers for NCSC CP6 (resilience across a "system of systems"), Going Dark, Intelligence Evolved, No Time to Lie and Most On-Theme. The Manchester town in the demo is fictional and illustrative.

## Features

- **Cascade predictions.** The shared engine predicts what fails next and when, finds single points of failure and ranks what to fix first. A what-if mode tests "what if this fails?" before it happens.
- **Works with no internet.** Tablets share reports device to device (Nearby Connections) or over a phone hotspot through the base station. Reports are saved on every change.
- **Form CD-1 field reports.** Photo, GPS location and METHANE-style details. "Go there" shows the distance and direction to a reported place.
- **Say what you see.** Speak (or type) one sentence and the app drafts the report offline, with no model and no network. The user always confirms the draft.
- **Is it real? (No Time to Lie).** Reports are graded by source (a photo counts as first-hand) and corroborated across devices. A device repeating itself still counts as one voice. Stale or unverified reports prompt a check automatically.
- **Intelligence that ages.** Reports fade after 10 minutes and bottom out after an hour. Five live intelligence stages run from direction to dissemination.
- **Self-correcting predictions.** Learns how long each service's backup really lasts from what happened in the field, using only the shared log.
- **Delivery receipts.** Shows which devices already hold a given report, worked out from data the devices already share.
- **SITREP.** A short plain-English situation report that every device builds identically from the same log. Copy or print it from the dashboard.
- **Honest demos.** Any scripted run is labelled REPLAY and never presented as live.

## What's in the repo

| Path | What it is |
|---|---|
| `packages/engine` | The shared cascade engine (TypeScript): predictions, sync and confidence decay. Used by every app. |
| `packages/scenario` | The fictional Manchester dependency map. |
| `apps/mobile` | Tablet app (Capacitor + React). Runs on Android, or in a browser for development. See `apps/mobile/README.md`. |
| `apps/dashboard` | Control-room dashboard (React + Vite). |
| `apps/base-station` | Small laptop server for the hotspot path (`/sync` and a WebSocket on port 8080). |
| `tools/simulator` | Fake devices and scripted scenarios, for testing and as a backup demo. |
| `docs/` | `writeup.md` (submission write-up), `pitch.md` (pitch and demo script), `base-station.md` (base station setup). |
| `demo/` | Pitch website: a static page running the real engine, with a section per track and app screenshots. Open `demo/index.html`. See `demo/README.md`. |
| `plan.md`, `todo.md`, `leena.md` | Build plan, remaining work, and the delivery receipts / SITREP plan. |

## Run it

Needs Node.js 18+.

```bash
npm install          # once, from the repo root
npm test             # all tests
```

**Tablet app in a browser.** Open `http://localhost:5173/?device=1` and `?device=2` in two tabs: each is a separate device (its own name and log), and they sync with each other over a browser stand-in for the radio. File in one tab and its receipt ticks "✓" for the other within about 2 s.

```bash
npm run dev:mobile
```

**Dashboard, with simulated devices.** Run each command in its own terminal:

```bash
npm run dev:base                                  # base station on :8080
npm run dev:dashboard                             # dashboard on :5174
npm run sim -- --devices 3 --script substation    # fake devices report Substation North failing
```

More simulator scripts: `--script healthy` (reset to all green), `--script restore`, `--script details` (photos, GPS, source grading), `--replay` (labelled REPLAY), `--backdate 45` (reports 45 minutes old), `--once` (devices go silent afterwards: Silence as Signal). The base station also serves the built dashboard at `http://localhost:8080` (`npm run build -w @domino/dashboard`).

**Android build.** Needs JDK 17 and Android SDK 34:

```bash
npm run android:apk -w @domino/mobile
```

**Hotspot demo (no internet).** Turn on a phone hotspot with mobile data off and connect the laptop and tablets to it. Run `npm run dev:base` on the laptop. On each tablet, long-press **DOMINO**, open Settings and enter `http://<laptop-ip>:8080`. The base station prints its LAN address when it starts. Step by step: [docs/base-station.md](docs/base-station.md).

**Pitch site.** No build step: open `demo/index.html` in a browser. To update the live copy, copy `demo/index.html`, `demo/engine.js` and `demo/img/` to the pitch-site repo.
