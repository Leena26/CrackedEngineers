# Domino: Build Plan (SpyHack 2026)

> **Domino**: field reports in, cascade predictions out, shared device-to-device with no internet.
> Entered for: **Main (NCSC CP6, system of systems)**, **Going Dark**, **Intelligence Evolved** (+ Most On-Theme).
> Source brief: `solutions-track (4).md`. This file covers **who builds what, in which order, and how we prove each phase works before moving on**.

---

## 0. Ground rules

1. **The contract (section 2) is agreed first and then frozen.** Changing it needs all 3 devs to agree, and the engine's tests must be updated in the same commit.
2. **No phase starts until the previous phase's Test Gate passes.** If a gate fails, the dev who owns it fixes it while the others help or carry on with work that does not depend on it. Nobody builds on a red gate.
3. **One shared engine.** The cascade logic is written once in TypeScript (`packages/engine`) and imported by both the Android app and the dashboard. There is never a second copy.
4. **Always keep a demo you can show.** From Phase 2 onward, `main` must always run end to end. Work on branches and merge only at gates.
5. **Fall back early.** If Nearby Connections is not working by the **14:45 decision point**, we switch to the LAN-hotspot transport (section 5, Phase 3) and stop fighting it.
6. **Be honest in the demo.** The Manchester scenario is fictional. Replays are labelled as replays.

---

## 1. Team split

| | **Dev 1: Android** | **Dev 2: Web** | **Dev 3: Engine, Data & Story** |
|---|---|---|---|
| **Owns** | `apps/mobile` (Capacitor + React + TS), the custom **Nearby Connections** Kotlin plugin, on-device storage, the field reporting UX | `apps/dashboard` (React + Vite), `apps/base-station` (Node HTTP + WebSocket server, LAN only), control-room look | `packages/engine` (cascade, SPOF, decay, merge, restoration, silence), `packages/scenario` (Manchester data), `tools/simulator` (fake devices), all engine tests, pitch, write-up, demo video |
| **Main risk** | Nearby plugin and Android permissions | Live graph rendering and keeping it in sync with the engine | Engine correctness and edge cases (cycles, ties, stale data) |
| **Depends on** | Engine API (Dev 3), base-station `/sync` (Dev 2) | Engine API (Dev 3), simulator (Dev 3) for testing without a tablet | Nobody. Works fully independently from minute one |

Why it splits this way: Dev 3's work is pure TypeScript with no UI, so it can be built and tested from the start without waiting for anyone. Dev 3's **simulator** also lets Dev 2 build the whole dashboard before the tablet can send anything. Dev 1 can start on the riskiest piece (Nearby) straight away, because the UI only needs the contract types.

---

## 2. Shared contract (agree 11:30–11:50, then freeze)

### 2.1 Repo layout (npm workspaces monorepo)

```
/packages/engine        # pure TS, zero deps, used by mobile and dashboard   (Dev 3)
/packages/scenario      # manchester.json + JSON schema + validator          (Dev 3)
/apps/mobile            # Capacitor React app + android/ native plugin       (Dev 1)
/apps/dashboard         # React + Vite + Cytoscape.js                         (Dev 2)
/apps/base-station      # Node: serves dashboard, /sync, WebSocket            (Dev 2)
/tools/simulator        # CLI that pretends to be N devices                   (Dev 3)
/docs                   # pitch, write-up, screenshots                        (Dev 3)
```

Root scripts: `npm run test` (all workspaces), `npm run build`, `npm run dev:dashboard`, `npm run dev:base`, `npm run sim`.

### 2.2 Types (`packages/engine/src/types.ts`)

```ts
export type NodeId = string;        // "substation-north"
export type DeviceId = string;      // "tablet-1"
export type Status = "working" | "struggling" | "failed" | "unknown";

export interface ServiceNode {
  id: NodeId;
  name: string;                     // plain words, shown on screen: "Water pump"
  sector: "power" | "telecoms" | "water" | "health" | "transport" | "fuel" | "gov";
  critical: boolean;                // counts towards single-point-of-failure scores
  position: { x: number; y: number };  // map/graph coordinates (0..1000)
  /** Each group is REQUIRED. Inside a group, ANY one member is enough (OR).
   *  Simple dependency = one group with one member. Gives us AND/OR (stretch) without changing the contract. */
  dependsOn: { anyOf: NodeId[] }[];
  /** Minutes this node survives after losing a required group (battery, generator, tank). 0 = fails immediately. */
  bufferMinutes: number;
  bufferLabel?: string;             // "battery", "generator", "water tank"
}

export interface Scenario { id: string; name: string; nodes: ServiceNode[]; }

/** The ONLY thing devices exchange. Append-only, never edited. */
export type DominoEvent =
  | { kind: "report";    id: string; deviceId: DeviceId; seq: number; ts: number;
      nodeId: NodeId; status: Exclude<Status, "unknown">; backupRunning?: boolean; note?: string }
  | { kind: "restored";  id: string; deviceId: DeviceId; seq: number; ts: number; nodeId: NodeId }
  | { kind: "heartbeat"; id: string; deviceId: DeviceId; seq: number; ts: number;
      deviceName: string; area?: NodeId[] }          // nodes this device normally reports on
  | { kind: "reset";     id: string; deviceId: DeviceId; seq: number; ts: number; scenarioId: string };
// id = `${deviceId}:${seq}` so it is globally unique with no server. ts = epoch ms.
```

### 2.3 Engine API (`packages/engine/src/index.ts`)

```ts
mergeEvents(a: DominoEvent[], b: DominoEvent[]): DominoEvent[]          // union by id, sorted (ts, id)
versionVector(events): Record<DeviceId, number>                         // highest seq seen per device
missingFor(events, theirVector): DominoEvent[]                          // what to send a peer
deriveState(scenario, events, now): Record<NodeId, NodeState>           // latest report wins + confidence decay
computeCascade(scenario, state, now): Record<NodeId, Prediction>
whatIf(scenario, state, breakIds: NodeId[], now): Record<NodeId, Prediction>
singlePointsOfFailure(scenario): { nodeId; dependentCriticalCount; dependents: NodeId[] }[]
restorationPlan(scenario, state, now): { nodeId; servicesSaved: number; saves: NodeId[] }[]   // stretch
inferSilence(scenario, events, now, opts): { area: NodeId[]; deviceId; silentForMs }[]        // stretch

interface NodeState  { status: Status; reportedAt?: number; byDevice?: DeviceId; confidence: number /*0..1*/ }
interface Prediction {
  status: Status;                    // what it is or will be
  failAt?: number;                   // epoch ms, undefined = not predicted to fail
  minutesLeft?: number;
  cause: NodeId[];                   // chain, e.g. ["substation-north","water-pump"] -> explains WHY
  inferred: boolean;                 // true if from silence or what-if, shown as lower confidence
}
```

**Cascade rule (write this in the pitch too):** a node fails at the earliest time any required group has *all* its members failed, plus `bufferMinutes`. A node reported failed fails at its report time. A node reported working with `backupRunning` is treated as already on buffer. Computed by repeating until nothing changes (handles cycles, max N iterations).

**Confidence decay:** `confidence = 1` for reports younger than 10 min, then falls linearly to `0.2` at 60 min. Below 0.4 the UI shows "old report" (faded tile). Same constants on every device, because the code is shared.

### 2.4 Sync protocol (same for Nearby and LAN)

1. On connect, each side sends `{ type: "hello", deviceId, deviceName, vector }`.
2. Each side replies with `{ type: "events", events: missingFor(myEvents, theirVector) }`.
3. Each side runs `mergeEvents` and saves the result. Done. Re-sending is harmless (merge is idempotent).
4. New local events are pushed to all connected peers right away.

Payload is JSON. A report is under 200 bytes. Base station: `POST /sync` (body = hello+events, response = missing events) and a WebSocket `/live` that pushes the merged log to dashboards.

### 2.5 Scenario v1: fictional Manchester (Dev 3 writes it, all review)

| id | Name (on screen) | Depends on | Buffer |
|---|---|---|---|
| substation-north | Substation North | none | 0 |
| substation-south | Substation South | none | 0 |
| telecom-exchange | Telephone Exchange | substation-north | 120 min battery |
| mast-a | Mobile Mast A | substation-north, telecom-exchange | 240 min battery |
| mast-b | Mobile Mast B | substation-south, telecom-exchange | 240 min battery |
| water-pump | Water Pumping Station | substation-north | 0 |
| water-tower | Water Tower | water-pump | 180 min tank |
| hospital | City Hospital | {substation-north OR substation-south}, water-tower | 720 min generator |
| care-home | Care Home | substation-north, water-tower | 60 min |
| fuel-depot | Fuel Depot | substation-south, road-bridge | 480 min |
| road-bridge | Road Bridge (lifting) | substation-north | 0 |
| traffic-control | Traffic Control | substation-north, telecom-exchange | 30 min UPS |
| control-room | Council Control Room | {substation-north OR fuel-depot}, telecom-exchange | 360 min generator |

Substation North is the deliberate single point of failure (the demo's "three critical services rely on this one substation" moment). All values are illustrative and are labelled that way in the UI and the pitch.

---

## 3. Phase overview

| Phase | Time | Goal | Gate owner |
|---|---|---|---|
| 0 | 11:30–12:00 | Contract, repo, scaffolds, Nearby spike started | All |
| 1 | 12:00–13:00 | Engine working and tested; app and dashboard render the scenario | Dev 3 |
| 2 | 13:00–14:00 | **Rough end-to-end**: tablet report, then dashboard turns red over LAN | Dev 2 |
| 3 | 14:00–15:30 | **Offline mesh** (Nearby) + store-and-forward + confidence decay | Dev 1 |
| 4 | 15:30–16:30 | Polish, Four-Minute Warning board, restoration planner, before/after | All |
| 5 | 16:30–17:00 | **Feature freeze.** Silence as Signal only if every gate is green | All |
| 6 | 17:00–18:00 | Rehearse, record backup video, write-up, submit | Dev 3 leads |

Short stand-up (2 minutes) at every gate: each person says green or red and any blocker.

---

## 4. Phase-by-phase detail

### Phase 0: Setup & contract (11:30–12:00)

**All (first 20 min, together):** read section 2 aloud, agree on it, Dev 3 commits `types.ts` + `manchester.json` + root workspace config. Confirm with an organiser that one project can be entered in several challenges.

**Dev 1 (Android)**
- `npm create vite` (React TS) in `apps/mobile`, add Capacitor, `npx cap add android`, run on the tablet.
- Start the Nearby spike immediately: empty Capacitor plugin `DominoNearby` (Kotlin) with `com.google.android.gms:play-services-nearby`. Add the manifest permissions: `BLUETOOTH_SCAN`, `BLUETOOTH_ADVERTISE`, `BLUETOOTH_CONNECT`, `NEARBY_WIFI_DEVICES`, `ACCESS_FINE_LOCATION`, `ACCESS_WIFI_STATE`, `CHANGE_WIFI_STATE`.
- Check that both test devices have Google Play services and are on Android 12+ (or note what is different).

**Dev 2 (Web)**
- Vite React TS in `apps/dashboard`. Add `cytoscape`. Render a blank dark "control room" layout.
- Scaffold `apps/base-station` (Node + `ws`), serve `/health`, and plan to serve the built dashboard statically.
- Find the laptop's LAN IP and test a phone hotspot with **mobile data off** (this is the fallback network).

**Dev 3 (Engine)**
- `packages/engine` with Vitest, `types.ts`, stub functions that throw "not implemented".
- `packages/scenario/manchester.json` + a validator (every `dependsOn` id exists, no self-dependency, positions in range).

**✅ Gate 0 (12:00)**
- [ ] `npm install && npm run build` passes from the repo root on all 3 laptops.
- [ ] `npm run test` runs (stubs may be skipped, but the runner works). The scenario validator passes on `manchester.json`.
- [ ] The Capacitor hello-world app runs on the tablet **and** the phone.
- [ ] The dashboard renders the 13 nodes as dots at their positions (just dots, no logic yet).
- [ ] The base station responds to `GET /health` from the tablet's browser over the hotspot.

---

### Phase 1: Core pieces in parallel (12:00–13:00)

**Dev 3: Engine (highest value in the whole project)**
- `deriveState`: latest `report` or `restored` per node by `(ts, id)`; nodes with no reports are `working` (default healthy town) with confidence 1; `reset` events clear everything before them.
- `computeCascade` with buffers, AND/OR groups, cause chains and cycle safety.
- `whatIf` = `computeCascade` on a copy of the state with the chosen nodes forced to failed, marked `inferred: true`.
- `singlePointsOfFailure`: for each node, count the critical nodes that would fail (eventually) if it alone failed. Sort from highest to lowest.
- `mergeEvents`, `versionVector`, `missingFor`.

**Dev 1: Android field app UI (works with no network)**
- Main screen in landscape: big tiles (green/amber/red/grey), a list/map toggle, and a top status bar placeholder (`Offline · 0 nearby · last synced —`).
- Bottom sheet: **Working / Struggling / Failed** (huge buttons), "Backup running?" Yes/No, **Restored**, quick-pick notes ("flooded", "no fuel", "smoke seen").
- Local event log saved with `@capacitor/preferences` or SQLite (`@capacitor-community/sqlite`). It must survive killing and reopening the app.
- First-launch screen: device name only. Generate a `deviceId` once and keep it.
- Keep working on the Nearby spike in the background: **advertise + discover + connect + send a "ping" string between the tablet and the phone.**

**Dev 2: Dashboard + base station**
- Cytoscape graph from the scenario: node colour from `Prediction.status`, arrows from `dependsOn`, dashed arrows for OR groups.
- Panels (they can show fake data for now): **Four-Minute Warning** countdown list, **Single Points of Failure**, **Devices** (last seen), **Timeline** (teleprinter style, monospace, newest at the top).
- Base station: keeps the merged event log in memory and also saves it to `events.json` after every change; `POST /sync`; WebSocket `/live` broadcasts the full log on every change.

**✅ Gate 1 (13:00), owned by Dev 3. Engine unit tests must all pass:**
- [ ] No reports, so every node is `working` and nothing has `failAt`.
- [ ] Substation North fails at T. Water pump `failAt = T` (0 buffer). Mast A `failAt = T+240m`. Telephone exchange `T+120m`.
- [ ] **Chained buffers:** water tower `T+180m` (pump fails at T, then 180-minute tank). Hospital is not failed because of power (South is still OK in its OR group), but it fails through the water tower: `T+180m+720m`.
- [ ] **OR group:** fail North *and* South, so the hospital power group fails at max(failAt of North, failAt of South).
- [ ] **Cause chain:** `care-home.cause` = `["substation-north", "care-home"]` or through the water tower, whichever is earlier, and the chain is correct.
- [ ] **Cycle safety:** a hand-written 2-node cycle (A needs B, B needs A) finishes and gives a sensible result.
- [ ] `restored` after `failed` brings the node and its downstream nodes back to working.
- [ ] `whatIf` does not change the real state (the input is not modified).
- [ ] SPOF: Substation North is ranked #1 and lists at least 3 critical dependents.
- [ ] **Merge properties** (looped tests with random event sets): `merge(a,b) == merge(b,a)`, `merge(a,merge(b,c)) == merge(merge(a,b),c)`, `merge(a,a) == a`. Duplicate ids are kept only once.
- [ ] `missingFor(mine, theirVector)` returns exactly the events they do not have.
- [ ] Performance: `computeCascade` on 13 nodes takes under 5 ms (it will run on every tap).

Also at Gate 1 (not blocking, but checked):
- [ ] Dev 1: the tablet saves a report and still has it after the app is killed and reopened. **Nearby: two devices discover each other.** If they cannot by 13:00, raise it at the stand-up.
- [ ] Dev 2: the dashboard shows all panels with placeholder data. `curl -X POST /sync` with a sample event returns 200 and the event appears in `events.json`.

---

### Phase 2: Rough end-to-end (13:00–14:00)

The goal is the **full loop through the ugliest working path**: tablet report, then sync over the LAN hotspot, then the base station, then the dashboard. After this phase we always have something to demo.

**Dev 3**
- Publish the engine as a workspace package and help Dev 1 and Dev 2 wire it in (pair with each for 10 minutes).
- `tools/simulator`: `npm run sim -- --devices 3 --script substation` sends heartbeats + the substation-fails script to the base station with realistic timing. Add `--replay` to send a labelled replay. **This is also the "Play scenario" backup for the demo.**
- Start the pitch outline (`docs/pitch.md`): problem, user (council emergency planner in a storm), demo flow, the four intelligence stages, Cold War framing.

**Dev 1**
- Wire the engine: each tap appends an event, then `deriveState`, then `computeCascade`, and the tiles and the "What happens next" card update straight away. Example card text: *"Water pump failed. Hospital loses water in about 3 hours."*
- **LAN transport** (`transports/lan.ts`): every 5 seconds, if the base-station URL is reachable, `POST /sync` with hello+events and merge the reply. The URL is set in a hidden settings screen.
- Banner *"Saved. Will send to other devices when nearby"* + an **Undo** button for 10 seconds (undo = append a new report with the previous status; the log is never edited).

**Dev 2**
- Wire the engine into the dashboard: on each WebSocket message, `deriveState`, then `computeCascade` and `singlePointsOfFailure`, then re-render. Countdowns tick every second on the client.
- Devices panel built from heartbeats (`last seen 12s ago`). Timeline built from events.
- A banner on the dashboard: **"No internet in use · LAN only"** (check `navigator.onLine` plus a failed fetch to an outside URL).

**✅ Gate 2 (14:00), owned by Dev 2. End-to-end tests:**
- [ ] **E2E-1:** tablet on the hotspot (mobile data off). Tap Substation North, then Failed. The dashboard node turns red in **under 3 seconds**, and the countdowns appear.
- [ ] **E2E-2 (engine is the same everywhere):** the tablet and the dashboard show the **same** `minutesLeft` for Mast A (±1 min).
- [ ] **E2E-3:** `npm run sim -- --devices 3 --script substation` with no tablet connected gives the same dashboard picture as E2E-1.
- [ ] **E2E-4:** stop the base station, file 3 reports on the tablet, restart the base station. All 3 arrive (store-and-forward over LAN).
- [ ] **E2E-5:** Restored on Substation North turns everything downstream back to green on both screens.
- [ ] **Merge to `main`, tag `v0-e2e`.** This is the fallback demo from now on.

---

### Phase 3: Offline mesh + confidence decay (14:00–15:30), the riskiest phase

**Dev 1: Nearby transport** (`DominoNearby` Kotlin plugin + `transports/nearby.ts`)
- Strategy `P2P_CLUSTER`, service id `com.domino.mesh`. Advertise and discover at the same time and accept every connection automatically (it is a demo, but note "signed reports" as future work).
- Plugin methods: `start(deviceName)`, `stop()`, `send(endpointId, json)`, `broadcast(json)`. Events: `peerFound`, `peerConnected`, `peerLost`, `message`.
- On `peerConnected`, run the sync protocol (section 2.4). On a new local event, broadcast it.
- **Relay rule (store-and-forward):** after merging events from peer A, push any new ones to the other connected peers. A message that arrives twice is harmless because merge is idempotent.
- Status bar is live: `Offline · 2 nearby · last synced 12s ago`. Toast *"Received from Tablet 1"* plus a short highlight on the tile that changed.
- Heartbeat event every 60 seconds, sent through both transports.

**Dev 3: decay + hardening**
- Implement confidence decay in `deriveState` and add tests for it (a 5-minute-old report has confidence 1, 35 minutes gives ~0.6, 90 minutes gives 0.2).
- **Sync soak test:** a script that runs 3 in-memory "devices" with random connect/disconnect and random reports for 1,000 rounds and checks that all logs end up identical. This catches merge bugs before Dev 1 finds them on hardware.
- Help Dev 1 by testing the protocol with mock transports (the plugin's JS side can be unit-tested with a fake bridge).

**Dev 2**
- Faded or striped look for nodes below 0.4 confidence. Hover or click on a node shows *who* reported it, *when*, and how confident we are.
- **What-if mode** on the dashboard: click nodes to "break" them. They show as hatched amber with an `inferred` label and do not change the real state. A clear "Exit what-if" button.
- Panel for the four intelligence stages (Collection, Processing, Analysis, Dissemination), lit up by real activity (event received, merged, cascade recomputed, broadcast).

**⚠️ Decision point at 14:45:** if Gate test M-1 below does not pass yet, **switch to the LAN-hotspot transport for the demo** (it already works from Phase 2) and Dev 1 only keeps working on Nearby in a time box until 15:30. Either way, we tell the "no internet" story honestly: a hotspot with no internet is still offline.

**✅ Gate 3 (15:30), owned by Dev 1. Mesh tests (all devices in airplane mode, with Bluetooth and Wi-Fi turned back on but not connected to any network):**
- [ ] **M-1:** tablet to phone. A report on the tablet shows on the phone in under 10 seconds, with a toast.
- [ ] **M-2 (store-and-forward):** phone out of range or the app stopped. Tablet files 2 reports. Phone comes back, and both reports arrive with no user action.
- [ ] **M-3 (relay):** A↔B connected, then B walks to C (A is off). C receives A's reports through B.
- [ ] **M-4 (conflict):** both devices report the same node differently while disconnected. After reconnecting, both show the **same** final status (the later `ts` wins, ties broken by id).
- [ ] **M-5:** kill the app on both devices and reopen them. The logs are intact and they sync again.
- [ ] **M-6:** the phone, also connected to the hotspot, forwards mesh events to the base station. **The dashboard shows a report that was filed on an offline tablet.** (This is the bridge between mesh and dashboard.)
- [ ] **Decay:** set the simulator clock forward 45 minutes. Tiles fade on the tablet and the dashboard.
- [ ] Dev 3's 1,000-round soak test passes. All Gate 1 and Gate 2 tests still pass (regression).

---

### Phase 4: Polish + first stretch items (15:30–16:30)

**Dev 3**
- `restorationPlan`: for each failed node, run `computeCascade` as if it were restored and count how many services are saved before a horizon (for example 12 hours). Rank them. Unit tests: restoring Substation North ranks #1 in the substation scenario.
- Before/after data: two prediction sets (with and without the recommended repair) for the UI.
- Finish the pitch and the write-up draft. Take screenshots as features land.

**Dev 1**
- Demo mode: **long-press the title**, then load Manchester with everything green, then append a `reset` event (which spreads through the mesh so every device resets together).
- "Fix this first" line on the What-happens-next card, using `restorationPlan`.
- Visual pass: big text, high contrast, landscape, plain words (no "node" or "dependency" on screen). Check it from 2 metres away.

**Dev 2**
- Control-room look: dark green/amber CRT palette, monospace teleprinter timeline with a typing effect, map grid, the **"Four-Minute Warning"** heading on the countdown board.
- Restoration panel + **Before / After** toggle (two graphs side by side, or a toggle).
- "Play scenario (REPLAY)" button that calls the simulator endpoint. It shows a clear **REPLAY** badge while it runs.

**✅ Gate 4 (16:30): full demo dry run, twice, timed**
- [ ] Run the demo script (section 7) from a reset to the end, **twice in a row with no restarts**, in under 3.5 minutes.
- [ ] Hand the tablet to someone who has not seen it (a nearby team or an organiser). They file a report in **under 5 seconds** with no explanation.
- [ ] The restoration planner shows Substation North as the top fix. Before/after shows the difference.
- [ ] The REPLAY path works with the tablet turned off (proves the backup works).
- [ ] Full regression: all automated tests green, and E2E-1, M-1 and M-2 re-run by hand.
- [ ] Merge to `main`, tag `v1-demo`.

---

### Phase 5: Feature freeze (16:30–17:00)

Only if **every** gate is green: **Silence as Signal** (Dev 3 engine + Dev 2 UI + Dev 1 heartbeat area tags).
- `inferSilence`: a device whose heartbeats normally arrive every 60 seconds has been silent for over 3 minutes, so its `area` nodes become `unknown`, and `computeCascade` runs with them as possibly failed. The predictions are `inferred: true`.
- UI: a grey "?" tile, labelled *"No contact from Tablet 2 for 4 min, possibly failed (inference)"*.
- Tests: a unit test for the threshold, plus a manual test (turn the phone off and watch the dashboard after 3 minutes; set the threshold to 30 seconds for the demo and say so).

Otherwise this time is for **bug fixes only**. Nothing new merges after 17:00.

**✅ Gate 5 (17:00):** all automated tests green. Demo dry run passes again. `main` is tagged `v-final`. APK built (`./gradlew assembleDebug`) and installed on both devices from the final commit.

---

### Phase 6: Ship (17:00–18:00)

| Who | Task |
|---|---|
| Dev 3 | Final write-up: problem, CP6 mapping, Going Dark mapping, the four intelligence stages, what is real and what is illustrative, future work (the cut list: signed reports, LoRa, QR transfer, data mules, uncertainty ranges, human dependencies). Submit. |
| Dev 1 + Dev 2 | **Record the backup demo video before 17:30** (screen + a phone filming the table, showing airplane mode on camera). Then rehearse the live demo 2 more times. |
| All | 17:45: final check that the submission is in. Charge all devices. Put the laptop on the hotspot. Reset to demo mode. |

---

## 5. Fallbacks (decided in advance, so no arguing on the day)

| If this breaks… | …we do this |
|---|---|
| Nearby Connections (by 14:45) | LAN transport over a phone hotspot with mobile data off. The story is still "no internet". |
| Cytoscape layout or performance | Fixed positions from the scenario JSON (already in the contract), no auto-layout. |
| SQLite plugin | `@capacitor/preferences` with the whole log as one JSON string (it is small). |
| Live radio at the venue is noisy | REPLAY button (labelled), then the backup video. |
| Engine bug found late | Fix it in `packages/engine` with a failing test first. Both apps pick it up automatically. |

---

## 6. Definition of done per role

- **Dev 1:** a stranger can file a report in 3 taps and under 5 seconds. Reports survive app restarts. Two devices sync with no internet (Nearby, or the LAN fallback). Demo reset works across devices.
- **Dev 2:** the dashboard shows live colours, countdowns, SPOF, devices, timeline, what-if, restoration and before/after, with only a LAN connection. It looks like a Cold War control room and can be read from across a table.
- **Dev 3:** the engine is fully tested (all Gate 1 cases + soak test + decay + restoration). The simulator and replay work. The pitch, write-up and video are done and submitted.

---

## 7. Demo script (3 minutes), rehearsed at Gate 4

> Updated to match what is built. Same script as `docs/pitch.md` §5. The tablet says **Not working** (not "Failed"). Weak spots, Fix This First and what-if are on the **dashboard**, not the tablet.

1. **(15s)** "When the power goes, everything else falls like dominoes. Planners can't see what fails next, especially once the phones die."
2. **(15s)** Dashboard: a healthy Manchester (fictional). Point out the **"No internet in use · LAN only"** banner.
3. **(15s)** Turn on airplane mode on the tablet, on camera.
4. **(45s)** Tablet: tap Substation North, then **Not working**. The **REPORTED** stamp lands on Form CD-1. The details form opens (it follows METHANE): take a **photo**, add the **GPS** fix, answer "How do you know?" with *I can see it myself* (source grading). Close it and the **domino ripple** runs. The tablet shows what may stop next and when.
5. **(30s)** The second device shows the "Tablet 1 reported…" toast and the same ripple. The dashboard turns red/amber at the same time. No internet.
6. **(45s)** Dashboard: Four-Minute Warning countdowns. **Single Points of Failure** (read how many services rely on Substation North). **Fix This First**: "it saves N services" (read the real number off the screen), and toggle before/after. **What-if**: break the Telephone Exchange too. *(If time: turn off the second device and show Silence as Signal.)*
7. **(15s)** Disseminate: point at the tablet's delivery receipt (**✓ Phone 1 · ✓ Control room**), then tap **SITREP** on the dashboard: the same plain-English report every device would read out, with no connection.
8. **(15s)** Close: the intelligence stages (collect with METHANE, process with source grading, analyse, disseminate). "Civil defence for the 2020s: what survives when the lights go out." The scenario is illustrative. It is built for council staff, utility crews and volunteer responders. Opening it to residents is future work, because unverified reports could trigger false cascades.

---

## 8. Git workflow

- Branches: `android/*`, `web/*`, `engine/*`. Small PRs or direct merges at gates only.
- `packages/engine` changes need **tests in the same commit**, and a heads-up in the team chat (both apps depend on it).
- Never break `main` after tag `v0-e2e`. If it breaks, revert first and fix afterwards.
