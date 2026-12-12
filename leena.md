# Leena: delivery receipts and SITREP

Two features that strengthen what we already have. Neither changes how Domino works; both make it more convincing.

| # | Feature | Track it lifts | Estimate |
|---|---|---|---|
| 1 | **Delivery receipts**: each report shows who has received it ("✓ Phone 1 · ✓ Control room") | Going Dark, Intelligence Evolved (dissemination) | ~1 h |
| 3 | **SITREP**: one tap turns the current picture into a short, plain-English situation report | Intelligence Evolved, CP6, Most On-Theme | ~1 h |

**Rules**
- Do all the work on the `leena` branch. Merge to `main` only when `npm test` is green.
- **Everything below can be built and tested on a laptop.** No phone or tablet is needed. Ayo will check both features on the real devices afterwards (section 4).
- Feature freeze is **17:00**. If time runs short, finish **#1** first: it's the stronger demo moment.
- Every change to the shared format must be **optional and additive**, so older builds keep working.

---

## 1. Delivery receipts

### What the user sees
- **Tablet and phone, receipt banner after filing:** `Report No. 0012 filed · ✓ Phone 1 · ⏳ Control room`. The ticks appear live as devices receive it.
- **Tablet and phone, Reports log:** each card gets a line such as `Reached: ✓ Phone 1 · ✓ Control room`. Reports from other devices show who else has them too.
- **Dashboard:** in the report hover card and the timeline, `Reached 2 of 3 devices`.

### How it works (no new connections needed)
Devices already tell each other **"what I have"** in every `hello` message: a version vector with the highest consecutive number seen from each device. A device **has** an event `e` if `vector[e.deviceId] >= e.seq`, or if it created the event.

We need two more sources of that information:
1. **Direct:** the vector from each nearby peer's `hello`, and the vector the base station returns from `/sync`.
2. **Second-hand (gossip):** to learn that a report reached the control room *through* another device, each heartbeat carries the sender's vector. Every device can then work out who has what, even for devices it never met.

### Changes

**a) Engine: `packages/engine`**
- In `src/types.ts`, add an optional field to `HeartbeatEvent`:
  ```ts
  /** What this device had when it sent the heartbeat (for delivery receipts). Optional: older builds ignore it. */
  seen?: VersionVector;
  ```
- New file `src/receipts.ts`, exported from `src/index.ts`:
  ```ts
  export const CONTROL_ROOM = "control-room";

  /** Who has event e, from (1) direct vectors we hold and (2) the latest heartbeat `seen` of every device. */
  export function receivedBy(
    e: DominoEvent,
    events: readonly DominoEvent[],
    direct: Record<DeviceId, VersionVector> = {},
  ): DeviceId[];

  /** Devices that could receive reports: anyone with a heartbeat in the last `windowMs` (default 10 min), plus CONTROL_ROOM if given. */
  export function knownDevices(events: readonly DominoEvent[], now: number, opts?: { windowMs?: number; includeControlRoom?: boolean }): DeviceId[];
  ```
  - `receivedBy` returns devices **other than the creator**, sorted, without duplicates.
  - Use only the **latest** heartbeat per device (by `ts`). An old heartbeat must not override a newer one.
  - The base station counts as `CONTROL_ROOM` (`"control-room"`, the same ID the dashboard already uses in `apps/dashboard/src/data/send.ts`).

**b) Tablet/phone sync: `apps/mobile/src/sync/hub.ts`**
- Store each peer's vector: `peerVectors = new Map<DeviceId, VersionVector>()`. Set it in the `msg.type === "hello"` branch of `handle()`, keyed by `msg.deviceId`.
- **Acknowledge quickly:** after merging events from a peer (the `events` branch of `handle()`), send that peer a `hello` back, debounced to at most once per 500 ms per peer. This tells the sender within a second that the report arrived. Without it, the sender would wait up to 15 s for the next routine `hello`.
- Add a getter `directVectors(): Record<DeviceId, VersionVector>`.

**c) Tablet/phone LAN sync: `apps/mobile/src/sync/lan.ts`**
- Add a getter for the base station's last `vector` (currently the private `serverVector`), exposed as `{ "control-room": serverVector }` once at least one sync has succeeded.

**d) Tablet/phone heartbeat: `apps/mobile/src/lib/runtime.ts`**
- In `beat()`, add `seen: versionVector(this.store.events)` to the heartbeat.
- Also send an **extra heartbeat about 2 s after new events arrive from someone else** (debounced), so receipts spread through relays without waiting 60 s.

**e) Tablet/phone UI**
- New component `Receipt` in `apps/mobile/src/ui/intel.tsx`. It takes an event and the device list and renders `✓ Phone 1 · ✓ Control room · ⏳ Tablet 2`:
  - Names come from `store.nameOf()`. The control room shows as **"Control room"**.
  - Show "⏳" only for devices in `knownDevices(...)` that don't have the event yet.
  - If nobody else is known yet, show `Saved on this device · will send when someone is nearby`.
- `apps/mobile/src/App.tsx`: put `Receipt` in the receipt banner (replacing the plain "Saved. It will be shared…" line), for the report just filed. Re-render as the hub or LAN changes (both already call `rerender`).
- `apps/mobile/src/ui/reports.tsx`: one `Reached:` line on every log card.

**f) Dashboard: `apps/dashboard`**
- Hover card and timeline: `Reached N of M devices`, using `receivedBy` and `knownDevices` from the engine.

### Local tests (no devices)
Run with `npm test` from the repo root.

- **Engine, `packages/engine/test/engine.test.ts`**
  - [ ] `receivedBy` finds a peer from a direct vector, finds a device from its latest heartbeat `seen`, ignores an older heartbeat, never lists the creator, and treats the vector as consecutive (seq 3 with only 1–2 known means not received).
  - [ ] `knownDevices` drops devices quiet for over 10 min and adds `control-room` when asked.
  - [ ] A heartbeat with `seen` passes `isEvent`, and `deriveState`/`computeCascade` are unaffected.
- **Tablet/phone sync, `apps/mobile/test/sync.test.ts`** (reuse `FakeRadio`)
  - [ ] A files → B merges → **B sends a hello back** → A's `directVectors()` shows B has it, with no 15 s wait (use `helloIntervalMs: 0`).
  - [ ] Relay A → B → C, where A and C never meet: after C's heartbeat (with `seen`) reaches A through B, `receivedBy` on A includes C.
  - [ ] The ack is debounced: 10 quick event messages produce at most 2 acks.
  - [ ] LAN: after a successful `tick()` against the fake server, `control-room` appears in the direct vectors.
- **Tablet/phone UI, `apps/mobile/test/intel.test.tsx`**
  - [ ] After filing, the banner shows `Saved on this device…` when alone. After a peer's heartbeat with `seen` is merged, it shows `✓ Phone 1`.
  - [ ] A log card shows `Reached: ✓ Phone 1`.
- **Base station, `apps/base-station/test/integration.test.ts`**
  - [ ] The tablet's real sync code against the real base station: after one `tick()`, the tablet's receipt includes "Control room".

**Done when:** all of the above pass, and in two browser tabs of the tablet app (`npm run dev:mobile`; tabs act as two devices over the browser mesh) filing in tab 1 shows `✓` for tab 2 within about 2 s.

---

## 3. SITREP (situation report)

### What the user sees
A **SITREP** button on the dashboard header, and in the tablet/phone Reports log. It opens a teleprinter-style card with **Copy** (and **Print** on the dashboard):

```
SITREP 15:20 · DOMINO · MANCHESTER (EXERCISE)
DOWN (3): Substation North (first-hand, confirmed by 2), Water Pumping Station, Road Bridge (lifting).
NEXT TO FAIL: Care Home ~40 min · Telephone Exchange ~2 h · Water Tower ~3 h.
FIX FIRST: Substation North (saves 10 services).
WEAK SPOT: 9 critical services rely on Substation North.
UNVERIFIED: Fuel Depot, one second-hand report. Check requested.
DISPUTED: City Hospital: Phone 1 says OK.
OPEN CHECKS: Substation South (asked by Control room, 4 min ago).
SILENT: Tablet 2, no contact for 6 min.
SOURCES: 7 reports from 3 devices · 4 first-hand.
```

### How it works
**One pure function in the shared engine.** Every device (tablet, phone, dashboard) produces **the same sitrep from the same log**, even with no connection. That consistency is a point worth making in the pitch.

### Changes

**a) Engine: new file `packages/engine/src/sitrep.ts`**, exported from `src/index.ts`:
```ts
export interface SitrepLine { label: string; text: string }
export interface Sitrep { title: string; lines: SitrepLine[]; text: string }

export function buildSitrep(
  scenario: Scenario,
  events: readonly DominoEvent[],
  now: number,
  opts?: { place?: string; exercise?: boolean; silenceMs?: number; clock?: (ts: number) => string },
): Sitrep;
```
- Build it only from functions we already have: `deriveState`, `computeCascade`, `restorationPlan`, `singlePointsOfFailure`, `corroborate`, `checkRequests`, `inferSilence`. Add no new analysis logic.
- **Leave out lines with nothing to say.** In a healthy town it is just the title plus `ALL SERVICES OK. NOTHING EXPECTED TO FAIL.`
- `NEXT TO FAIL`: the first 3 by `failAt`, critical services first when times tie. Use rounded, plain times (`~40 min`, `~2 h`).
- `FIX FIRST` only if `servicesSaved > 0`. `WEAK SPOT` is the top `singlePointsOfFailure` entry.
- Device names come from heartbeats. The control room is "Control room".
- `clock` defaults to local `HH:MM`. **Tests pass a fixed UTC clock** so the output is stable.
- Keep `text` under about 1,000 characters, so it can be read aloud over a radio.

**b) Tablet/phone, `apps/mobile/src/ui/reports.tsx`:** a **SITREP** button in the Reports log header. It opens an overlay that uses the existing `.form-strip` and typewriter font. Add **Copy** using `navigator.clipboard.writeText`. The app runs on `localhost`, so the clipboard is allowed; show a "Copied" toast.

**c) Dashboard, `apps/dashboard/src/App.tsx`:** a **SITREP** button in the header badges. It opens a modal with **Copy** and **Print**. Add print CSS that hides everything except the sitrep.

### Local tests (no devices)
- **Engine, `packages/engine/test/engine.test.ts`**
  - [ ] Healthy town: only the title and `ALL SERVICES OK`.
  - [ ] Substation North failed (first-hand, two devices): `DOWN` lists it **first** with "confirmed by 2"; `NEXT TO FAIL` starts with the soonest critical service; `FIX FIRST: Substation North`; `WEAK SPOT` shows the right number.
  - [ ] Second-hand only → it appears in `UNVERIFIED`. Two devices disagree → `DISPUTED`.
  - [ ] An open check request appears in `OPEN CHECKS`; once answered, it doesn't.
  - [ ] A device quiet past `silenceMs` appears in `SILENT`.
  - [ ] **Same result from any device:** shuffle the event list (and merge it from two halves); the `text` is identical.
  - [ ] Empty sections are left out; `text` is under 1,000 characters for the full substation scenario.
- **Tablet/phone UI, `apps/mobile/test/intel.test.tsx`**
  - [ ] Reports log → SITREP opens and shows the `DOWN` line after a failure; Copy calls the clipboard (mock `navigator.clipboard`).
- **Dashboard** (optional; it has no tests yet). The engine tests cover the content. If there's time, add `vitest` and a single render test that clicks SITREP and finds the title.

**Done when:** all of the above pass, and the dashboard (`npm run dev:base`, then `npm run sim -- --script substation`) shows a sitrep matching the example layout.

---

## 4. Checks on the devices (Ayo, after both features are merged)
Ayo will run these on the Galaxy Tab and the Galaxy A14. Nothing to do here until sections 1 and 3 are green.

- [ ] File on the tablet. The phone (nearby, no internet) shows the toast, and the **tablet's receipt shows "✓ Phone 1" within about 2 s**.
- [ ] Phone app closed: the tablet shows `⏳ Phone 1`. Reopen the phone app and the tick appears.
- [ ] With the hotspot and base station running: the tablet's receipt shows `✓ Control room`, and the dashboard says `Reached 2 of 2`.
- [ ] SITREP on the tablet, the phone and the dashboard shows **the same text** for the same moment.
- [ ] Copy works on Android (paste it into a notes app).

---

## 5. Order and checkpoints
1. Engine `receivedBy` / `knownDevices` and their tests.
2. Hub ack, LAN vector and heartbeat `seen`, with sync tests.
3. Receipt UI on the tablet/phone and dashboard, with UI tests. **Push to `leena`**, and message the team that receipts are ready for the device check.
4. Engine `buildSitrep` and its tests.
5. SITREP on the dashboard, then the tablet/phone. **Push.**
6. `npm test` green → merge to `main` (fast-forward, or merge `main` in first) → tell Ayo to run section 4.
