# Making every track strong

> How Domino can score highly on each track it enters: what judges will look for, what we already have, what to add, and the one demo moment that proves it.
> Time left: about 2.5 hours of building (feature freeze at **17:00**), then rehearsal and submission (see `todo.md`).
> Owners: **Ayo** = tablet/phone app · **Leena** = dashboard/base station · **Dev 3** = pitch, write-up, organiser.
> Effort: **S** ≈ 30 min · **M** ≈ 1 h · **L** ≈ 2 h. Build the ⭐ items first.

---

## The short version: what to build, in order

| # | Feature | Track it lifts | Owner | Effort |
|---|---|---|---|---|
| ⭐1 | **"Go there" compass**: distance and arrow from you to a reported problem, offline | Going Dark | Ayo | M |
| ⭐2 | **Check requests (tasking)**: "Please check Substation South" sent over the mesh, shown as a task, answered by a report | Intelligence Evolved | Ayo + Leena | M |
| ⭐3 | **Corroboration**: "Confirmed by 2 devices" / "Contradicted by Phone 1" on every service | No Time to Lie, Intelligence Evolved | Ayo (shared logic in engine) + Leena (dashboard badge) | M |
| ⭐4 | **Pitch lines and the CP6 research link** (below) | Main, all | Dev 3 | S |
| 5 | **Mesh map on the dashboard**: which device heard from which, how a report hopped | Going Dark | Leena | M |
| 6 | **Battery-saver mode** on the tablet (dark screen, slower heartbeats) | Going Dark ("no power") | Ayo | S |
| 7 | **Intelligence cycle strip** on the dashboard lighting up Direct → Collect → Process → Analyse → Disseminate | Intelligence Evolved | Leena | S |
| 8 | **Cold War touches**: teleprinter sound on new reports, "FLASH" priority for hurt people | Most On-Theme | Leena / Ayo | S |

If time runs out, ⭐1–⭐4 alone make every track defensible.

---

## 1. Main challenge: NCSC CP6, resilience across a "system of systems"

**What CP6 asks for:**
1. Model how systems depend on each other.
2. Understand knock-on risk, including many systems relying on one component.
3. Borrow ideas from natural-disaster research.

**What we already have (strong)**
- A dependency model with *AND / OR* ("hospital needs Substation North **or** South") and backup times (battery, generator, tank).
- A cascade engine where every prediction has a **reason**: "Hospital fails in 15 h: Substation North → Water Pump → Water Tower (3 h) → Hospital (12 h)".
- **Shared weak points**: "9 critical services rely on Substation North".
- **Restoration ranking**: fix this first, it saves the most services, with before/after.
- Live field data feeding the model, even with no internet.

**What to add or say**
- **Say the research link out loud (Dev 3, S).** Our approach uses two standard ideas from disaster-cascade and infrastructure-interdependency research:
  - **time-to-failure with buffers**, as used in disaster and business-continuity planning for "maximum tolerable outage";
  - **recovery prioritisation**: repair the node that saves the most downstream services.

  Put that in one sentence on the pitch slide and in the write-up. Today it's in the code but not in the story.
- **"Bring your own town" (Dev 3 or Leena, S):** show `packages/scenario/manchester.json` for 10 seconds and say "a council can describe its own services in one file". It proves the method isn't hard-coded to the demo.
- **Cyber angle (Dev 3, S):** one line saying a cyber attack on a substation's control system cascades exactly like a storm, so the same tool supports cyber resilience planning. This is NCSC's home turf.

**Demo moment:** one tap on Substation North, and the dominoes fall across water, phones, roads and health. Then the dashboard says "**9 critical services rely on this one substation. Fix it first: saves 10.**"

**Pitch line:** *"Every operator sees its own network. Domino shows what fails next across all of them, and why, from a single field report."*

---

## 2. Going Dark: navigate *and* communicate with no internet, power or signal

**What judges will look for:** does it **really** work offline? Is it decentralised? Can people both **communicate** and **navigate**? Does it cope with **no power**?

**What we already have (strong on "communicate")**
- ✅ **Tested on real hardware**: tablet ↔ phone over Bluetooth / Wi-Fi Direct, no internet, no server.
- Photos travel too (shrunk to about 11 KB).
- Store-and-forward: a device that was away catches up when it comes back. Devices relay for each other.
- GPS position recorded with no internet.
- Hotspot base station as a second path to the control room.

**What to add**
- ⭐ **"Go there" compass (Ayo, M):** on any report with a location (in the Reports log and on the form), a **Go there** button opens a big arrow and a distance: "**Water Pumping Station · 340 m · ↗**". The arrow uses the phone's compass and GPS. **No maps, no internet, no signal needed.** This makes "navigate" true.
  - Also show "Can emergency vehicles reach it: **No**" and "Road blocked" in that view, so the user knows to go on foot.
- **Mesh map on the dashboard (Leena, M):** devices as dots, a line between devices that are talking, and each report showing its path ("Phone 1 → Tablet 1 → Control room"). It makes the invisible radio visible to judges.
- **Battery-saver mode (Ayo, S):** a switch in Settings that dims the screen, turns off the animations and slows heartbeats from 60 s to 5 min. Ties into "no power".
- **Offline proof on camera (all, S):** airplane mode on, Bluetooth on, in the backup video and live. The header already says **NO INTERNET · Sharing with 1 nearby device**.

**Demo moment:** both devices in airplane mode. File on the phone, and the tablet's stamp and dominoes fall seconds later. Then tap **Go there** on the phone and turn around: the arrow swings to the problem.

**Pitch line:** *"No towers, no internet, no server. Every device carries the whole picture and passes it on, and it can point you to the problem."*

---

## 3. Intelligence Evolved: aid the stages of the intelligence process

**What judges will look for:** clear **stages** (direction → collection → processing → analysis → dissemination → feedback), real support for each, and **source reliability**.

**What we already have (strong)**

| Stage | In Domino today |
|---|---|
| Collection | Field reports, photos, GPS, METHANE details, device heartbeats |
| Processing | Merge and de-duplicate logs from many devices, confidence decay, **source grading** ("seen first-hand" / "second-hand" / "unconfirmed") |
| Analysis | Cascade predictions with reasons, weak spots, restoration ranking, **Silence as Signal** (a quiet device is evidence) |
| Dissemination | Mesh to every device, dashboard, the "what goes down next" alert, Reports log |

**What to add**
- ⭐ **Direction / tasking: check requests (Ayo + Leena, M).** Completes the cycle.
  - From the dashboard, or a long-press on a tablet row: **"Please check Substation South"**. This is a new optional event kind, `request`, travelling over the mesh like any report.
  - On every device it shows as a **task**: a pinned card with "Control room asks: please check Substation South · 2 min ago".
  - When someone files a report on that service, the task shows **answered** on every screen ("Answered by Phone 1 · Not working").
  - Auto-suggest: when a report goes stale ("Not sure · old report") or a device goes quiet (Silence as Signal), the dashboard offers "Request a check".
- ⭐ **Corroboration (see No Time to Lie):** analysis that weighs sources, not just the latest report.
- **Intelligence cycle strip (Leena, S):** Direct → Collect → Process → Analyse → Disseminate across the bottom of the dashboard. Each step lights up as real events happen (request sent, report in, merged, cascade recomputed, sent to devices).
- **Name it in the pitch (Dev 3, S):** use the exact words of the cycle on one slide, each with the screen that does it.

**Demo moment:** the dashboard sends "Please check Substation South". It pops up on the phone, the volunteer files **Not working** with a photo, and the dashboard shows the task answered and the new cascade. One loop, every stage named.

**Pitch line:** *"Domino runs the whole intelligence cycle in the field: tasking, collection, processing, analysis and dissemination, even with no internet."*

---

## 4. No Time to Lie: decide whether something is real, defeat disinformation

**Today: weak.** Only enter this track if ⭐3 is built.

**What we already have**
- Source grading on each report.
- Old reports fade ("Not sure · please check").
- Every device resolves conflicting reports the same way.

**What to add**
- ⭐ **Corroboration score (Ayo + engine, M; Leena shows it):**
  - For each service, count the **independent devices** whose latest report agrees with the current status, and those that disagree.
  - Show it on the row and the form: "**Confirmed by 2 devices**", or in amber "**Unconfirmed · 1 second-hand report**", or "**Disputed: Phone 1 says OK**".
  - A failure reported **only second-hand** and by **one device** is shown as **"Unverified"**: the ripple shows hatched and inferred, not solid.
  - This makes a single false report visibly weak, which is exactly what defeats a hoax.
- **Photo evidence counts (S):** a report with a photo plus "seen first-hand" counts as stronger in the score.
- **Ask for a second pair of eyes (S, reuses ⭐2):** an unverified failure automatically suggests "Request a check" to the nearest other device.
- **The honest framing (Dev 3, S):** "In a crisis, rumours cascade like failures. Domino treats every report as evidence with a source and a weight, and asks for confirmation before it trusts a single voice."

**Demo moment:** a second-hand-only report from one phone says the hospital has failed. It appears as **Unverified** with hatched dominoes. A check is requested, the tablet reports **OK** with a photo, and the hospital shows **Disputed → OK, confirmed by 2**. The rumour is defeated on screen.

---

## 5. Most On-Theme: Cold War

**Today: very strong.** Civil-defence poster look, crest, stencil type, Form CD-1, rubber stamps, "Four-Minute Warning", hazard stripes.

**Cheap extras (S each, only if there's time)**
- A **teleprinter clatter** sound on the dashboard when a report arrives (generated, so it works offline).
- **Priority tags** in period style: **FLASH** when someone is hurt, **IMMEDIATE** for Not working, **ROUTINE** for OK.
- A one-line **origin story** in the pitch: Britain's Cold War **ROC posts and civil-defence wardens** reported from the field by telephone and teleprinter when the networks were expected to fail. Domino is that idea for today, with no wires at all.
- The demo reset could read **"EXERCISE · EXERCISE · EXERCISE"**, as real civil-defence drills were announced.

**Pitch line:** *"The Cold War asked what survives when the lights go out. Domino answers it for a modern town."*

---

## 6. Things that help every track

- **Honesty slide (Dev 3):** the town and times are illustrative; the method, the engine and the offline mesh are real and tested on hardware. Judges trust teams that say this.
- **Numbers to quote:**
  - 69+ automated tests;
  - cascade computed in under 5 ms;
  - a report with a photo is about 11 KB;
  - mesh connection in about 4 s;
  - two-tap report.
- **One user, one story:** a council emergency planner in a storm. Mention the others in one line.
- **Backup video before 17:30.** It protects every track if the room's radio is noisy.

---

## Suggested split for the next 2.5 hours

| Person | Build | Then |
|---|---|---|
| **Ayo** | ⭐1 Go there compass → ⭐3 corroboration (engine + tablet) → ⭐2 tasks on the tablet | 6 Battery-saver if time |
| **Leena** | ⭐2 "Request a check" on the dashboard → show corroboration and tasks → 5 mesh map | 7 cycle strip, 8 teleprinter |
| **Dev 3** | ⭐4 pitch lines for every track, CP6 research link, cyber line, ROC origin story, honesty slide | Confirm the multi-track entry with an organiser **first** |

**Shared format change (agree before building ⭐2):** a new optional event kind, so older builds simply ignore it:

```ts
{ kind: "request"; id; deviceId; seq; ts; nodeId: NodeId; note?: string } // "please check this service"
```

A request counts as answered when any device files a report or a fix for that service after the request's time. No extra event is needed.
