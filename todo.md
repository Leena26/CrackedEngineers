# Domino: what's left to finish

> Status as of 14:10. Soft deadline **17:00** (feature freeze), submission **18:00** (see `plan.md` §8).
> The work is split into **three independent lanes**: each person can work alone until the shared checkpoints at the bottom.
> Rule from `plan.md`: nothing new merges after 17:00. Fix bugs only. Run `npm test` before every push to `main`.

---

## Where we are

| Part | Status |
|---|---|
| Shared engine + Manchester scenario | ✅ One engine, used by tablet and dashboard. 27 + 3 tests |
| Tablet app | ✅ Home screen, Form CD-1, details (photo, GPS, METHANE), reports log, domino ripple, demo reset. 30 tests. Tested on the Galaxy Tab |
| Dashboard | ✅ Live graph, countdowns, weak spots, restoration, what-if, Silence as Signal, timeline, devices |
| Base station | ✅ `/sync` + WebSocket. 4 integration tests with the tablet's real sync code |
| Simulator | ✅ `npm run sim` (live, replay, healthy, restore, backdate). 5 tests |
| Everything on `main` | ✅ `d2ebbb5`. 69 tests passing |
| **Real hardware, end to end** | ❌ **Never run** (shared checkpoint A) |
| **Device-to-device mesh (Nearby)** | ❌ **Never tested with 2 devices** (Ayo, riskiest item) |

---

## Lane 1: Ayo (Android tablet and mesh)

Needs: the tablet, a second Android phone with Google Play services, the USB cable. Doesn't need anyone else until checkpoint A.

### 1.1 Mesh with a second Android device (Gate 3). **Do first; decision at 14:45**
- [ ] Install `apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk` on the second phone.
- [ ] Both devices: Bluetooth on, location on, permissions allowed. Header shows **Sharing with 1 nearby device**.
- [ ] **M-1:** a report on the tablet appears on the phone in under 10 s, with the toast and the domino ripple.
- [ ] **M-2:** phone app closed, tablet files 2 reports, reopen the phone. Both arrive.
- [ ] **M-3:** relay A → B → C if a third device is available.
- [ ] **M-4:** both report the same service differently while apart. After meeting, both show the later one.
- [ ] A report **with a photo** crosses over Bluetooth and appears in the phone's Reports log.
- [ ] **If M-1 fails by 14:45:** stop. The demo uses the hotspot (LAN) path, which is already built and tested. Tell the team in the chat.

### 1.2 Get the tablet demo-ready
- [ ] Take one photo and choose **"While using the app"**, so no camera permission prompt appears in front of judges.
- [ ] Decide whether the real GPS location shows on screen. If not, tap **Don't include** during the demo.
- [ ] Media volume up (the domino clacks), Bluetooth on, screen brightness up.
- [ ] **Stranger test:** hand it to someone who hasn't seen it. They should file a report in under 5 s with no help. Note anything they get stuck on.
- [ ] Charge it: it was at 19%.

### 1.3 Optional, only if 1.1 and 1.2 are done
- [ ] Draining backup gauges on "On backup" rows.
- [ ] A "Why?" chain on the form: Substation North → Water Pump → Water Tower → Hospital.

### 1.4 Before 17:00
- [ ] Final APK built from the latest `main` (`npm run android:apk -w @domino/mobile`), installed on every demo device.

---

## Lane 2: Leena (dashboard and base station)

Needs: a laptop. Can test without the tablet using `npm run sim`. Doesn't need anyone else until checkpoint A.

### 2.1 Show the new report details on the dashboard. **Do first**
The tablet now sends optional `photo`, `details` and `detailsFor` on report events (types in `packages/engine/src/types.ts`). The dashboard ignores them at the moment.
- [ ] Fold `detailsFor` events into the report they belong to. Copy the logic of `buildLog` in `apps/mobile/src/ui/reports.tsx`.
- [ ] Show the photo thumbnail and details in the hover card and the timeline: how known, hazards, people affected, anyone hurt, vehicle access, GPS.
- [ ] Show `howKnown` as source grading ("Seen first-hand" / "Second-hand" / "Unconfirmed"). It's a strong Intelligence Evolved point.
- [ ] Add a simulator script that sends a report with details and a small photo, so this can be tested and demoed without the tablet.

### 2.2 Demo polish
- [ ] A clear **"No internet in use · LAN only"** banner.
- [ ] A clear **REPLAY** badge whenever `npm run sim -- --replay` is used.
- [ ] Readable from across a table and in a screen recording (large text, high contrast).

### 2.3 Base station ready for the room
- [ ] A one-page "how to start it" note: hotspot on with mobile data off, `npm run dev:base` on port **8080**, the IP to type into the tablet.
- [ ] The base station prints its LAN IP clearly at start-up so it can be read out during setup.

---

## Lane 3: Dev 3 (story, submission and housekeeping)

Needs: a laptop. Everything runs in a browser: `npm run dev:mobile` shows the **tablet app** (open two tabs to fake two devices), `npm run dev:dashboard` plus `npm run sim` shows the **dashboard**. Doesn't need anyone else.

### 3.1 Organiser and entry. **Do first**
- [ ] **Confirm with an organiser** that one project can be entered for Main (CP6) + Going Dark + Intelligence Evolved (+ Most On-Theme).
- [ ] Find out the exact submission format and where to submit.

### 3.2 Update the pitch and demo script to match what's built
- [ ] `docs/pitch.md` demo flow, as built now:
  - The tablet says **Not working** (not "Failed"); **what-if is on the dashboard**, not the tablet.
  - Show the moment: **REPORTED stamp → details form (photo, GPS) → domino ripple**.
  - "Fix this first" and weak spots are shown on the **dashboard**.
- [ ] Same changes to `plan.md` §7 (demo script).
- [ ] Add **METHANE** (the UK emergency-services incident checklist the report form follows) and **source grading** ("How do you know?"): the collection and processing stages of Intelligence Evolved.
- [ ] Add the "who is it for" line: council staff, utility crews and volunteer responders. Opening it to residents is future work, because unverified reports could cause false cascades.

### 3.3 Write-up (draft now, finish at checkpoint D)
- [ ] The problem, and how it maps to CP6.
- [ ] Going Dark: offline mesh plus the hotspot fallback.
- [ ] Intelligence Evolved: collect → process → analyse → disseminate.
- [ ] Cold War framing: civil defence, Form CD-1, Four-Minute Warning.
- [ ] "What is real and what is illustrative": the Manchester town, dependencies and backup times are made up. The method and the offline tool are real.
- [ ] Future work:
  - signed reports and verified resident reporting
  - LoRa radio
  - QR transfer
  - data mules
  - uncertainty ranges
  - human dependencies (staff)
  - real asset data
- [ ] Known limitations (below), stated honestly.

### 3.4 Screenshots (browser builds, no tablet needed)
- [ ] Tablet: home screen, Form CD-1, REPORTED stamp, details form, reports log.
- [ ] Dashboard: healthy town, after Substation North fails, restoration and before/after, Silence as Signal.
- [ ] Update the pitch site in `docs/site` with them if time allows.

### 3.5 Housekeeping
- [ ] The repo is **public**: check no answers, keys or personal data are committed (look at the `NCC` branch in particular).
- [ ] Add a short root `README.md`: what Domino is, how to run each part, where the docs are.
- [ ] `package-lock.json` and `tools/simulator/sim.js` (file mode) have harmless local changes from `npm install`. Commit or discard.

---

## Shared checkpoints (the only times we need each other)

| When | Who | What |
|---|---|---|
| **A. ~15:00** | Ayo + Leena | **End-to-end on real hardware (Gate 2).** Phone hotspot with mobile data off. Leena starts the base station and dashboard. Ayo sets the tablet's control room address (long-press **DOMINO** → Settings → `http://<laptop-ip>:8080`). The tablet still has an old test address, `localhost:8787`. Then: **E2E-1** a report turns the dashboard red within 3 s. **E2E-2** same time left on both screens (±1 min). **E2E-4** reports filed while the base station is down arrive later. **E2E-5** "It's been fixed" turns both screens green. If the mesh works, also **M-6**: the phone forwards a tablet's offline report to the dashboard. |
| **B. 16:00–16:45** | All three | **Two timed dry runs** of the 3-minute script in a row, from a demo reset, using Dev 3's updated script. Also check the backup path with the tablet off: `npm run sim -- --devices 3 --script substation`, and `--replay` (labelled). |
| **C. before 17:30** | All three | **Record the backup demo video**: screen recording plus a phone filming the table, with airplane mode shown on camera. Feature freeze from 17:00. |
| **D. 17:30–18:00** | Dev 3 leads | Finish the write-up with the video link, the repo (`main`) and the pitch site. **Submit by 18:00**, then check it went through. |

---

## Known limitations (say them honestly if asked)
- Mesh sync has only been tested with simulated radios, until Lane 1.1 is done.
- Anyone with the app can report. There's no verification yet; this is a tool for known responders.
- Photos are shrunk to about 11–20 KB so they fit one Bluetooth message, so they're low resolution by design.
- Predictions use illustrative backup times, not real infrastructure data.
