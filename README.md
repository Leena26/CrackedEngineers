# Domino

**See what fails next, with no internet.**

When the power goes, everything else falls like dominoes: water pumps stop, mobile masts run down their batteries, and hospitals switch to generators that last only so long. Each operator sees its own network, but nobody sees **what fails next, or when**. And once the phones die, the people in the field can't share what they do know.

Domino lets responders report what is working and what isn't from a tablet or phone. It **predicts what fails next, when, and why**, and shares that picture **device to device, with no internet, grid power or mobile signal**. A control-room dashboard shows the whole town, its hidden single points of failure, and the one repair that saves the most services.

Built at **SpyHack 2026** by team **CrackedEngineers**.

**Pitch site:** https://mideyy7.github.io/domino-pitch/ · **Full pitch and demo script:** [docs/pitch.md](docs/pitch.md) · **Demo video:** _[add link]_

| Control room: Substation North has failed | Field app: what fails next, and when |
|---|---|
| ![Dashboard showing the cascade from Substation North, Fix This First and Four-Minute Warning countdowns](demo/img/dash-cascade.webp) | ![Tablet app showing services not working and on backup with time left](demo/img/tab-ripple.webp) |

> The Manchester town in the demo is **fictional and illustrative**: its services, dependencies and backup times are made up. The engine, the apps, the offline sync and every prediction are real.

---

## Tracks

| Track | How Domino answers it |
|---|---|
| **Main: NCSC CP6**, resilience across a "system of systems" | **Models dependencies** between sectors, including "needs A *or* B" and how long each service lasts on backup. **Predicts knock-on failures** with a reason chain for each one, and finds **single points of failure** (one substation sits under 9 of the 10 other critical services). **Learns from disaster cascades**: time-to-failure with buffers, and repair-what-saves-most-first (**Fix This First**). A cyber attack on a substation cascades exactly like a storm, so the same model serves cyber resilience. |
| **Going Dark** | Report, predict and share all work with **no internet, no server and no signal**. The engine runs on every device; reports travel over a Bluetooth / Wi-Fi Direct mesh. **Proven on two real Android devices**, both ways, with photos. **Go there** navigates to a fault with GPS and the compass only. |
| **Intelligence Evolved** | The full cycle, live on the shared log: **Direct** (check requests) → **Collect** (METHANE-style field reports, voice) → **Process** (source grading, confidence decay) → **Analyse** (cascade, corroboration, single points of failure, learned backup times) → **Disseminate** (mesh, delivery receipts, SITREP). |
| **Most On-Theme** (Cold War) | Britain's Royal Observer Corps reported from the field because the networks were expected to fail. Domino is that idea for today: **Form CD-1**, the **Four-Minute Warning** board and a **teleprinter** feed. *Civil defence for the 2020s.* |

Track-by-track detail: [docs/pitch.md](docs/pitch.md).

---

## How it works

```mermaid
flowchart LR
  T["Tablet<br/>field app + engine"] <-- "Bluetooth / Wi-Fi Direct mesh" --> P["Phone<br/>field app + engine"]
  T -- "local Wi-Fi (hotspot, no internet)" --> B["Base station<br/>laptop"]
  P -- "local Wi-Fi" --> B
  B -- "WebSocket" --> D["Control-room<br/>dashboard + engine"]
```

- **One transparent rule.** A service fails when something it needs has gone *and* its own backup (battery, generator, tank, stock) has run out. "Needs A or B" is supported. Every prediction carries its cause chain, such as *Substation North → Telephone Exchange → Mobile Mast B*. No black box.
- **One engine, everywhere.** `packages/engine` runs on the tablet, the phone, the dashboard and the pitch site. There is never a second copy. A full prediction runs on the tablet in milliseconds.
- **Reports are tiny append-only events.** When two devices meet, each sends only what the other is missing and relays it onward. Merging is always safe, so every device ends up with the same picture with no server. Photos are shrunk to fit one Bluetooth message.
- **No single point of failure in Domino itself.** Every device holds the full log and runs the engine. Lose any device, including the control room, and the rest carry on.

## Features

**Field app** (Android; also runs in a browser)
- **Form CD-1** reports: OK / Problems / Not working, with an optional photo, GPS fix and METHANE-style details (hazards, access, people affected, casualties).
- **Say what you see:** speak one sentence and the app drafts the report offline. You always confirm it.
- **Domino ripple**, **backup gauges** and **Why?** chains: what depends on a service, how much backup is left, and why it will fail.
- **Check requests**, **Go there** (arrow and distance from GPS and the compass), and **delivery receipts** showing which devices hold each report.

**Engine** (TypeScript)
- Cascade prediction with timings, single points of failure, **Fix This First** with before/after, and **What-if** (break something hypothetically without touching the real picture).
- **Self-correcting predictions:** learns how long backups really last from what happened in the field.
- **Source grading and corroboration:** seen first-hand / second-hand / unconfirmed; confirmed / unverified / disputed. A device repeating itself is still one voice. **Confidence decay** fades reports after 10 minutes.

**Control-room dashboard**
- Live dependency map with Overview, Cascade, Risk and Restore lenses; **Four-Minute Warning** countdowns; **teleprinter** timeline; a live intelligence-cycle strip.
- **Silence as Signal:** a device that stops checking in is evidence that its area may have failed.
- **SITREP:** a one-tap plain-English situation report, built identically on every device from the same log.

**Honest by design:** any scripted run is labelled **REPLAY** and never presented as live, and the illustrative town is labelled as such in every app.

---

## Run it

Needs **Node.js 18+**.

```bash
npm install     # once, from the repo root
npm test        # 149 tests across the engine, scenario, base station, dashboard and app
```

### Try it in a browser (2 minutes, no devices needed)

Run each command in its own terminal:

```bash
npm run dev:mobile                                # field app on :5173
npm run dev:base                                  # base station on :8080
npm run dev:dashboard                             # dashboard on :5174
```

- Open `http://localhost:5173/?device=1` and `?device=2` in two tabs. Each tab is a separate device with its own log, and they sync through a browser stand-in for the radio. File a report in one and watch it appear in the other.
- Open `http://localhost:5174` for the control room. To fill it without devices, run `npm run sim -- --devices 3 --script substation` (fake devices report Substation North failing).

More simulator scripts: `--script healthy` (reset to all green), `--script restore`, `--script details` (photos, GPS, source grading), `--replay` (labelled REPLAY), `--backdate 45` (reports 45 minutes old), `--once` (devices go silent afterwards, for Silence as Signal).

### On real Android devices

Needs JDK 17 and Android SDK 34.

```bash
npm run android:apk -w @domino/mobile    # builds apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk
```

**Offline demo:** turn on a phone hotspot with **mobile data off** and join it from the laptop and the devices. Run `npm run build -w @domino/dashboard` once, then `npm run dev:base`. It prints its address and serves the dashboard at `http://localhost:8080`. On each device, long-press **DOMINO** → Settings → enter `http://<laptop-ip>:8080`. Step by step: [docs/base-station.md](docs/base-station.md).

---

## Repository

| Path | What it is |
|---|---|
| `packages/engine` | The shared cascade engine: predictions, sync, learning, corroboration, SITREP. |
| `packages/scenario` | The fictional Manchester town. The whole town is one JSON file, so a council could describe its own. |
| `apps/mobile` | Field app (Capacitor + React), with a Java plugin for Google Nearby Connections. See [apps/mobile/README.md](apps/mobile/README.md). |
| `apps/dashboard` | Control-room dashboard (React + Vite). |
| `apps/base-station` | Small laptop server for the hotspot path (`/sync` and a WebSocket on port 8080). |
| `tools/simulator` | Fake devices and scripted scenarios, for testing and as a backup demo. |
| `demo/` | The pitch site: a static page running the real engine. See [demo/README.md](demo/README.md). |
| `docs/` | [pitch.md](docs/pitch.md) (full pitch, tracks, demo script, Q&A), [writeup.md](docs/writeup.md) (submission write-up), [base-station.md](docs/base-station.md) (control-room setup). |
| `plan.md`, `todo.md`, `strong.md`, `leena.md` | Our build plan and working notes from the hackathon. |
| `ncc.md`, `Findings.md`, `ncc_solvers/`, `M209.ps1`, `Morse.ps1` | Separate from Domino: our solutions to the NCC Group cipher challenges. |

## What is real, and the limits

- **Real:** the engine, both apps, the offline mesh and hotspot sync, the dashboard and base station, and every prediction, computed live from reports.
- **Illustrative:** the town, its dependencies and its backup times. Real use would load operators' asset data and local resilience forum risk registers.
- **Limits:** the mesh is proven on two real devices; a three-device relay has been tested only with simulated radios. Reports are not signed yet, so Domino is for known responders, not the public. After airplane mode, nearby sharing has to be switched off and on again in Settings.
- **Next:** signed reports, LoRa radio, QR-code transfer, uncertainty ranges on timings, and real asset data.
