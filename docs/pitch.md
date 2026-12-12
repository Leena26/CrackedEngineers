# Domino: pitch

> **See what fails next, with no internet.**
> Field reports in, cascade predictions out, shared device to device when there is no internet, no signal and no grid.
>
> **Main challenge:** NCSC Problem Book CP6, *"How do we build resilience across a 'system of systems'?"*
> **Also entered for:** Going Dark, Intelligence Evolved and Most On-Theme _(multi-track entry to be confirmed with the organisers)_.
> **Links:** repo `main` branch · pitch site https://mideyy7.github.io/domino-pitch/ (`demo/index.html`) · demo video: _[add link at checkpoint D]_

Every part of this pitch answers CP6. The other tracks are ways Domino does that, not separate stories.

**Contents**
1. [Domino in one minute](#1-domino-in-one-minute)
2. [Main track: CP6](#2-main-track-cp6)
3. [Going Dark](#3-going-dark)
4. [Intelligence Evolved](#4-intelligence-evolved)
5. [Most On-Theme: the Cold War](#5-most-on-theme-the-cold-war)
6. [What we built](#6-what-we-built)
7. [Demo script](#7-demo-script-under-5-minutes)
8. [Q&A](#8-qa-likely-judge-questions)
9. [Honesty: real, illustrative, limitations](#9-honesty-real-illustrative-limitations)
10. [Future work](#10-future-work)
11. [Setting up on the day](#11-setting-up-on-the-day)

**Numbers to remember:** 13 services in the demo town · Substation North sits under **9 of the 10** other critical services · fixing it first **saves 10** in the next 12 hours · City Hospital fails at **15 h**, through its water, not its power · **0 bytes** over the internet.

---

## 1. Domino in one minute

**What it is.** A **field app** on tablets and phones, a **control-room dashboard** on a laptop, and **one cascade engine** inside both. Devices talk to each other directly over Bluetooth and Wi-Fi Direct.

**What it does.** **Report → Predict → Share.** Someone on the ground files a one-tap report. Domino predicts what fails next, **and when**, and why. Every device gets the same picture, with no internet and no server.

**Who it is for.**
- **Main persona: a council emergency planner** during a storm or cyber incident that has taken out power and phone signal. The control room watches one dashboard.
- **Field staff, utility crews and volunteer responders** carry a tablet or phone.
- **Utility operators** see how *their* failure spreads into *other* sectors. That cross-sector view is exactly CP6's gap.
- **Not residents, yet.** Reports are not signed, so the public would need verified reporting first (future work).

**Why it matters.** When the power goes, everything else falls like dominoes.
- **No service stands alone.** Mobile masts need power. The grid needs telecoms to be controlled. Hospitals need power, water and transport. Together they form a *system of systems*.
- **Failures cascade over hours, not seconds,** as batteries, generators and tanks run down, and they cross into services owned by different organisations.
- **Nobody sees the whole picture.** Each operator sees only its own network. The risk sits in the dependencies between them, and nobody is looking there.
- **Shared weak points are invisible.** Many "independent" services can rely on the same single component without anyone knowing.
- **The tools die with the grid.** The moment a cascade hits, phones, mobile data and internet go too. A resilience tool that needs the network fails with everything else. **Domino keeps working with no network at all.**

**Line to say:** *"CP6 asks how to make a system of systems resilient. You can't defend what you can't see, and you can't see it if your tools die with the grid. Domino shows what fails next, and when, from people on the ground, with no internet at all."*

---

## 2. Main track: CP6

CP6 sits in the NCSC's cyber-physical chapter, which covers critical national infrastructure and the operational technology that runs it. It asks how to build resilience across a "system of systems", and it cares about three things.

> ⚠️ These three come from our challenge brief. **Check the wording on the NCSC CP6 page before quoting it on a slide.** On stage, say "CP6 asks how to build resilience across a system of systems", which is the exact title.

| CP6 asks | What Domino does | Proof on screen |
|---|---|---|
| **Model how systems depend on each other** | A **dependency map** across power, telecoms, water, health, transport and fuel: each service, what it needs, including **"needs A *or* B"**, and how long it lasts on backup (battery, generator, water tank or fuel stock). | City Hospital is fed by Substation North *or* South (dashed lines). The Telephone Exchange battery lasts 2 h. |
| **Understand knock-on risk, including many systems relying on one component** | A **cascade engine** that predicts **what fails next and when**, with the **Why?** chain for every prediction. A **Single Points of Failure** panel counts how many critical services ultimately rely on each component. | Substation North sits under **9 of the 10** other critical services. |
| **Learn from natural-disaster cascades** | The outage is treated like a spreading disaster: live field reports in, a time-based forecast out, and **Fix This First**, which picks the single repair that saves the most services in the next 12 hours, with a before/after view. | Fixing Substation North **saves 10**. |

**Natural-disaster research link (say it).** Domino borrows two standard ideas from disaster-cascade and infrastructure-interdependency research:
- **Time-to-failure with buffers**, the "maximum tolerable outage" of business-continuity planning.
- **Recovery prioritisation:** repair the node that saves the most downstream services first.

**Cyber, not just storms.** A cyber attack on a substation's control system cascades exactly like a storm does. The same model, weak-spot analysis and repair ranking support cyber resilience planning, which is the NCSC's own ground.

**Bring your own town.** The whole town is one file (`packages/scenario/manchester.json`), so a council can describe its own services.

### Resilience goals: where each feature fits

We use the four standard cyber-resilience goals from NIST SP 800-160 Vol. 2.

| Goal | What CP6 needs | What Domino does |
|---|---|---|
| **Anticipate** | See the dependencies between sectors | Dependency map with "needs A *or* B" |
| **Anticipate** | Find common single points of failure | Single Points of Failure |
| **Anticipate** | Test "what if" before it happens | **What-if:** break any component hypothetically and see the cascade, without touching the live picture. Useful for planning and exercises. |
| **Withstand** | Know how long you have | Backup timing, a **draining backup gauge** on the tablet, and the **Four-Minute Warning** countdowns on the dashboard |
| **Withstand** | Explain the knock-on chain | **Why?** chain, for example *Substation North → Telephone Exchange → Mobile Mast B*. Transparent, not a black box. |
| **Withstand** | Keep sharing during the failure | **Offline mesh:** no internet, no server, no mobile signal |
| **Recover** | Restore in the right order | **Fix This First**. A **Restored** ("It's been fixed") report clears the services downstream. |
| **Recover** | Get people to the problem | **Check requests** task the field. **Go there** gives an arrow and a distance to the fault. |
| **Adapt** | Learn from real behaviour | **Self-correcting predictions:** *"Telephone Exchange lasts about 1 hour, not 2 hours."* |
| **Adapt** | Don't let bad information cascade | **Source grading and corroboration:** one second-hand report is never shown as fact. |

---

## 3. Going Dark

A resilience tool has to survive the failure it measures. The whole loop of report, predict and share works with **no internet, no grid power and no mobile signal**.

- **Prediction runs on each device**, not in a cloud. A tablet on its own still knows what fails next.
- **Offline mesh.** Reports are small append-only events. When two devices meet (Google Nearby Connections over Bluetooth and Wi-Fi Direct), each sends what the other is missing and relays it onward. Every device ends up with the same picture, with no server.
- **Tested on real hardware.** A Samsung Galaxy Tab A7 and a Galaxy A14 found each other and connected with no internet. They exchanged reports in both directions, **including photos**, and a device that had been away caught up by itself when it came back.
- **Navigate, not just communicate: Go there.** Any report filed with a GPS fix has a **Go there** button: a big arrow and the distance to the problem ("Water Pumping Station · 340 m · head north-east"), from GPS and the compass only. No maps, no internet, no signal. It warns "Vehicles can't reach it: go on foot" when the reporter said so.
- **Say what you see.** Voice reports work offline. The app drafts the report from one spoken sentence, and you confirm it.
- **Silence as Signal.** A device that stops checking in is itself evidence: the services it covered are flagged "possibly failed (inference)".
- **Hotspot fallback.** A phone hotspot with mobile data **off**, plus a laptop base station. Devices sync over the local network every few seconds. It is still no internet, and the dashboard shows **"No internet in use · LAN only"**.

---

## 4. Intelligence Evolved

Resilience needs a full intelligence cycle, and Domino runs one on the shared log. The dashboard's **Direct · Collect · Process · Analyse · Disseminate** strip lights up as each stage happens.

| Stage | In Domino |
|---|---|
| **Direct** | **Check requests (tasking).** The control room, or any tablet, asks the field to *"please check Substation South"*. The request travels over the mesh like a report and appears on every device as a task with **Check now**. It shows as **answered** everywhere as soon as anyone files a report for that service. Stale or unverified reports prompt a check automatically. |
| **Collect** | Field reports on **Form CD-1**. The details form follows **METHANE**, the UK emergency services' incident checklist, in plain words: exact location (GPS), type of problem, hazards, access, people affected and casualties. Plus a photo, voice reports and device heartbeats. |
| **Process** | **Source grading:** "How do you know?" → *I can see it myself* / *Someone told me* / *Not sure*, shown as **Seen first-hand / Second-hand / Unconfirmed**. A photo counts as first-hand. Logs from many devices are merged and de-duplicated. **Confidence decay:** a report starts to fade after 10 minutes and bottoms out after an hour. |
| **Analyse** | **Corroboration:** each service shows whether its status is **confirmed** by two or more devices, rests on **one second-hand report** (unverified, with its knock-ons hatched), or is **disputed**. A device repeating itself is still one voice. Also the cascade engine with its Why? chains, Single Points of Failure, Fix This First, What-if, learned backup times and Silence as Signal. |
| **Disseminate** | The mesh to every device in range, and the control-room dashboard. **Delivery receipts** show who has each report. **SITREP** turns the picture into a short report anyone can read out, identical on every device. |

---

## 5. Most On-Theme: the Cold War

The Cold War question for civil defence and continuity of government was **"what survives when the lights go out?"** Domino asks the same question about today's connected infrastructure.

- **Origin story.** Britain's **Royal Observer Corps posts and civil-defence wardens** reported from the field by telephone and teleprinter, on the assumption that normal networks would fail. Domino is that idea for today, with no wires at all.
- **Form CD-1:** the field report is styled as a civil-defence form, stamped **REPORTED** when filed.
- **Four-Minute Warning:** the dashboard's countdown panel, named after the UK's Cold War attack warning.
- **Teleprinter:** the dashboard's event timeline. The dashboard itself is a control room.

*Civil defence for the 2020s.*

---

## 6. What we built

**Tablet and phone app** (Android, also runs in a browser)
- **Form CD-1:** pick a service, file **OK / Problems / Not working**, and get a **REPORTED** stamp. An optional details form follows. Reports are saved on every change, so closing the app loses nothing.
- **Domino ripple:** shows what depends on the service and what may stop next, and when.
- **Backup gauges** drain live under every service on backup. **Why?** chains explain each prediction.
- **Say what you see**, **Check now**, **Go there**, and a **Reports log** showing who each report has reached.
- **Delivery receipts:** after filing, *✓ Phone 1 · ✓ Control room · ⏳ Tablet 2*, ticking live, even through relays.

**Shared cascade engine** (TypeScript)
- **One engine** used by the tablet, the dashboard and the pitch site. There is never a second copy.
- **One transparent rule:** a service fails when something it needs has gone and its own backup has run out. "Needs A or B" is supported. Every prediction carries its cause chain. It runs on the tablet in under 5 ms. There is no black box to trust, which matters for critical infrastructure.
- Also: Single Points of Failure, Fix This First, What-if, learned backup times, corroboration and confidence decay.

**Control-room dashboard**
- A live dependency map with four lenses: **Overview, Cascade, Risk, Restore**.
- **Four-Minute Warning** countdowns, **Silence as Signal**, a **teleprinter** timeline, the device list and **Reached N of N devices** on each report.
- **SITREP:** one tap turns the picture into a short plain-English report of what is down, what fails next, what to fix first, what is unverified or disputed, and which devices have gone silent. It can be read out over a radio, copied or printed.

**Sharing and support**
- **Reports are tiny append-only events.** Devices swap only what the other is missing, and merging is always safe. A large Bluetooth message holds about 24 KB, and photos are shrunk to fit one message.
- **Receipts and SITREP** run off the same log, so they cost no extra connections.
- **Base station:** a small laptop server for the hotspot path (`/sync` plus a WebSocket for the dashboard).
- **Simulator:** fake devices and scripted scenarios for testing and as a backup demo. Any scripted run is labelled **REPLAY**.
- **Reset demo (all devices):** one tap. It spreads like a report, so every device resets together.

---

## 7. Demo script (under 5 minutes)

Each beat names the resilience goal and the CP6 ask it proves. Say the line in *italics*. Read every number off the screen, not from memory. Do the checklist in [section 11](#11-setting-up-on-the-day) first.

| # | Time | Do | Goal · CP6 ask | Say |
|---|---|---|---|---|
| 1 | 0:00–0:25 | Title slide | Problem | *"CP6 asks how to make a system of systems resilient. Power, telecoms, water and hospitals all depend on each other. When one goes, the rest follow over hours, and the networks you'd use to coordinate go with them."* |
| 2 | 0:25–0:55 | Dashboard **Overview**: the healthy fictional town. Point at Substation North → Telephone Exchange (power to telecoms), then the two **dashed** lines into **City Hospital**, then back to the Telephone Exchange while you mention its battery | Anticipate · *model dependencies* | *"CP6's first ask is to model how systems depend on each other. Every service knows what it needs. The hospital is fed by Substation North **or** South, so it survives one going down. And every service has a backup: the phone exchange has a battery that lasts two hours. So failures spread over hours, not seconds."* |
| 3 | 0:55–1:15 | **Risk** lens: **Single Points of Failure** | Anticipate · *many systems relying on one component* | *"Before anything breaks, Domino finds the hidden weak point: nine of the ten other critical services rest on Substation North. No single operator sees that. Even the hospital, with two power supplies, fails through its water."* |
| 4 | 1:15–1:25 | Airplane mode on the tablet and phone, on camera. Turn Bluetooth and Wi-Fi back on. On both: long-press **DOMINO** → Settings → sharing **Off** → Save → **On** → Save. Point at the dashboard's **No internet in use · LAN only** | Withstand | *"Now we lose the network, as you would in the real thing. The devices find each other again over Bluetooth."* |
| 5 | 1:25–2:05 | Tablet: **Substation North → Not working** on Form CD-1. **REPORTED** stamp. Details: photo, GPS, *How do you know? → I can see it myself*, a hazard. The domino ripple runs. Point at a **backup gauge**, then open **Mobile Mast B** for the **Why?** chain | Withstand · *knock-on risk* | *"One field report, on a form that follows METHANE, the emergency services' checklist. The tablet works out what fails next and when: the water pump now, the care home in an hour, the phone exchange in two. And it shows why: Substation North, then the exchange, then the mobile mast. No black box, all on the device."* |
| 6 | 2:05–2:25 | Phone shows the toast and the same ripple. Tablet shows **✓ Phone 1**. Dashboard shows **Reached N of N devices** and a new **teleprinter** line. Then turn the phone **off** | Withstand | *"It reached the phone by Bluetooth with no internet, and the reporter can see it arrived. The control room's teleprinter has it too. I'm turning the phone off now: we'll come back to that."* |
| 7 | 2:25–3:05 | Dashboard **Overview**: **Four-Minute Warning**. **Restore** lens: **Fix This First**, read the number, toggle **Now** → **After repairing …**. Then **What-if** on the Telephone Exchange, and exit | Recover · *learn from disaster cascades* | *"CP6's third ask is to learn from natural-disaster cascades. We use two standard ideas from that research: how long each service lasts on its backup, and repairing first whatever saves the most services. Fix this one thing and you save ten services in the next 12 hours: here's before, here's after. And a storm or a cyber attack on a substation's control system cascades in exactly the same way, so this is cyber resilience planning too."* |
| 8 | 3:05–3:25 | Dashboard **Overview**: click **Substation South** → **Request a check from the field**. Tablet: the task appears, **Check now** → **OK**, *I can see it myself*. The dashboard shows the check as answered | Recover | *"The control room can task the field: go and check Substation South. The request travels over the mesh like a report, someone on site answers, and it shows as answered on every device."* |
| 9 | 3:25–3:45 | Tablet: **Say what you see** → *"Telephone exchange is down, I can see it."* Confirm the draft. Its row shows **Learned: lasts ~…, not 2 h** | Adapt | *"Voice reports work with no internet. The exchange failed sooner than its battery should have allowed, so Domino learns: it lasts about this long, not two hours. Every device learns the same thing from the same log."* |
| 10 | 3:45–4:05 | Dashboard: **Phone 1 silent** under No contact · possibly failed. Open **SITREP** | Recover | *"The phone that went quiet is itself evidence: the services it reported on are flagged as possibly failed. And one tap gives a situation report you can read out over a radio, identical on every device."* |
| 11 | 4:05–4:25 | Tablet: **Reports** → **📍 Go there** on the Substation North report. Then Substation North → **It's been fixed**. The knock-ons clear on the dashboard | Recover | *"An arrow and a distance to the fault, with no maps and no signal. The crew fixes it, files 'fixed', and everything downstream clears."* |
| 12 | 4:25–4:40 | Close | Whole of CP6 | *"In the Cold War, Royal Observer Corps posts reported from the field because the networks were expected to fail. Domino is that idea today: see the dependencies, anticipate the cascade, and keep working when the networks don't. And the whole town is one file, so any council can bring its own. Civil defence for the 2020s."* |

**Notes on the beats**
- **Beat 5:** the Telephone Exchange card has no Why? box, because it depends directly on the substation. Mobile Mast B's chain has three steps, so use that one.
- **Beat 9:** the learned time is (2 h + the observed time) ÷ 2, so it depends on how long after beat 5 you file. Read it off the screen.
- **Beat 10:** the phone is flagged within 70 seconds of going quiet. That's why it goes off at the end of beat 6.
- **Beat 11:** Go there shows about 0 m because you're standing where you filed. Say *"in the field, the crew would be somewhere else."* The Telephone Exchange stays down, because it was *reported* down in beat 9.

**If you run long, cut in this order:** the Learned tag in beat 9 (keep voice), Go there in beat 11 (keep "It's been fixed"), What-if in beat 7. Never cut beats 2, 3, 5 or 7: they carry CP6. You have about 20 seconds spare.

**If a question comes up:** show the Cascade lens for any service, or the Reports log with who each report has reached.

---

## 8. Q&A (likely judge questions)

- **"How is this different from a GIS dashboard?"** A dashboard shows what is down. Domino predicts **what goes down next and when**, across sectors, and it keeps working when the network that feeds a dashboard is gone.
- **"Where does the dependency data come from?"** In the demo, an illustrative town, labelled as such. For real use, from operators' asset registers and local resilience forum risk registers. The format is a plain JSON file, so you can bring your own town.
- **"Is this cyber?"** Yes. CP6 is in the NCSC's cyber-physical chapter. A cyber attack on substation control systems cascades exactly like a storm. Domino models the consequences, whatever the cause, and doesn't depend on the infrastructure under attack.
- **"Isn't Domino itself a single point of failure?"** No. There is no server. Every device holds the full log and runs the engine. Lose any device, including the control room, and the others carry on. Silence as Signal turns a lost device into information.
- **"What if someone files a false report?"** It is graded and shown as unverified until a second device confirms it. Check requests make verification one tap. Signed reports are next.
- **"Why trust the timings?"** Each one is shown with its cause and confidence, and it corrects itself from observed failures. The real values would come from operators.

---

## 9. Honesty: real, illustrative, limitations

**Real:** the method (dependency map, cascade rule, single points of failure, repair ranking); the offline tool (both apps, mesh sync, hotspot sync, dashboard, base station); every prediction, computed live from the reports; offline voice; self-correcting predictions.

**Illustrative (made up):** the Manchester town, its dependencies and its backup times. They are labelled "fictional, illustrative" in the app. Real use would load real asset data. Any scripted run is labelled **REPLAY** and never presented as live.

**Known limitations (say them if asked)**
- **Mesh testing:** proven on two real Android devices, both ways, with photos. A three-device relay has only been tested with simulated radios. The hotspot path is the tested fallback.
- **Mesh after the radio goes off:** after airplane mode, sharing has to be switched off and on in Settings before devices find each other again.
- **Unsigned reports:** anyone with the app can file a report. Corroboration and check requests weaken false reports, but reports aren't signed yet, so Domino is for known responders, not the public.
- **Compass accuracy:** Go there depends on GPS and the compass. Indoors or near metal the arrow can drift, so it also gives the direction in words.
- **Photos** are low resolution by design: about 11–20 KB, to fit one Bluetooth message.
- **Timings** are illustrative backup times, not real infrastructure data.

---

## 10. Future work

- **Signed reports and verified resident reporting**, so the public can contribute without false cascades.
- **More ways to move data:** LoRa radio for tiny messages over kilometres, QR-code transfer with no radio at all, and data mules (a vehicle or person carrying the log between areas that are cut off).
- **Uncertainty ranges** (many simulations) instead of single times.
- **Human dependencies:** staff, shift cover and fuel drivers.
- **Real asset data** from local resilience forum risk registers, in place of the illustrative town.

---

## 11. Setting up on the day

**Network and laptop**
1. On a spare phone, turn **mobile data off**, then **hotspot on**. Join it from the laptop, the tablet and the phone.
2. On the laptop: `npm run build -w @domino/dashboard` (once), then `npm run dev:base`. It prints the **control room address**. You can also find it with `ipconfig getifaddr en0`.
3. Open the dashboard at `http://localhost:8080/?silence=70`. Devices check in every 60 seconds, so never set silence below 60, or healthy devices look silent.

**Devices**
4. On each device: long-press **DOMINO** → **Settings** → control room address `http://<laptop-ip>:8080` → **Save**. The header should say **Control room connected**.
5. On one device: long-press **DOMINO** → **Reset demo (all devices)**. Every device and the dashboard go green.
6. Check both devices say **Sharing with 1 nearby device**. If not, switch sharing Off → Save → On → Save in Settings.

**Last checks**
- [ ] Dashboard: **2 field devices reporting**, **No internet in use · LAN only**, on the **Overview** tab.
- [ ] Both devices all green, sharing, and connected to the control room.
- [ ] Screen auto-lock off (or set to its longest) on both devices, with the Domino app open. A sleeping device stops checking in and shows as silent.
- [ ] The tablet on charge.
- [ ] Rehearse once end to end.

**Run it locally** (see the root `README.md`): `npm install`, then `npm run dev:mobile` (app; open two tabs for two devices), `npm run dev:base` plus `npm run dev:dashboard` (dashboard), `npm run sim` (fake devices) and `npm test`.
