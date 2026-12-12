# Domino: see what fails next, with no internet

> **Entered for:** Main challenge (NCSC CP6, resilience across a "system of systems"), Going Dark, Intelligence Evolved, No Time to Lie, and Most On-Theme _(multi-track entry to be confirmed with the organisers)_.
> **Links:** repo `main` branch · pitch site `demo/index.html` (live at https://mideyy7.github.io/domino-pitch/) · demo video: _[add link at checkpoint D]_

## The problem

When the power goes, everything else falls like dominoes. Water pumps stop, mobile masts run down their batteries, traffic control goes dark, and hospitals switch to generators that last only so long. Each operator sees its own network, but **nobody sees what fails next, or when**. Once the phones die, the people in the field can't share what they *do* know.

### How Domino answers CP6

NCSC problem CP6 asks how to build resilience across a "system of systems". It cares about three things:

| CP6 asks for | What Domino does |
|---|---|
| Model how systems depend on each other | A dependency map: each service, what it needs (including "needs A **or** B", such as a hospital fed by two substations), and how long it lasts on backup: battery, generator, water tank or fuel stock. |
| Understand knock-on risk, including many systems relying on one component | A cascade engine that predicts **what fails next and when**, with the reason chain for every prediction. A **Single Points of Failure** panel counts how many critical services ultimately rely on each component. |
| Learn from natural-disaster cascades | The outage is treated like a spreading disaster: live field reports in, a time-based forecast out, and a **Fix This First** planner that picks the single repair saving the most services in the next 12 hours, with a before/after view. This borrows two standard ideas from disaster-cascade and infrastructure-interdependency research: **time-to-failure with buffers** (the "maximum tolerable outage" of business-continuity planning) and **recovery prioritisation** (repair the node that saves the most downstream services first). |

**Cyber, not just storms.** A cyber attack on a substation's control system cascades exactly like a storm does. The same model, weak-spot analysis and repair ranking support cyber resilience planning, which is NCSC's own ground. **Bring your own town:** the whole town is one file (`packages/scenario/manchester.json`), so a council can describe its own services.

## Who it is for

**Council staff, utility crews and volunteer responders**: known people carrying a tablet during an outage, with a control room watching one dashboard. Opening it to residents is future work. There is no report verification yet, so an unverified report could trigger a false cascade.

## What we built

- **Tablet app (Android, also runs in a browser).** Pick a service and file **OK / Problems / Not working** on **Form CD-1**. A **REPORTED** stamp confirms it is filed. An optional details form follows (photo, GPS, how you know, hazards, people affected, injuries, vehicle access). A **domino ripple** then shows what depends on it and what may stop next and when. Reports are saved on every change, so closing the app loses nothing.
- **Shared cascade engine (TypeScript).** One engine used by the tablet, the dashboard and the pitch site. There is never a second copy. It is a simple, transparent rule: a service fails when something it needs has gone and its backup has run out. It runs on the tablet in milliseconds.
- **Control-room dashboard.** A live dependency graph of the town and **Four-Minute Warning** countdowns. Also: Single Points of Failure, Fix This First with before/after, **what-if** (break something hypothetically without touching the real picture), **Silence as Signal**, a **teleprinter** timeline, and the list of devices.
- **Delivery receipts.** After filing, the tablet shows who has the report: **✓ Phone 1 · ✓ Control room · ⏳ Tablet 2**, ticking live as devices receive it, even through relays. Every card in the Reports log says who it has reached, and the dashboard shows **Reached 2 of 3 devices**.
- **SITREP.** One tap turns the current picture into a short, plain-English situation report (what is down, what fails next, what to fix first, what is unverified or disputed, which devices have gone silent). It can be read out over a radio, copied or printed. Every device builds **the same SITREP from the same log**, even with no connection.
- **Base station.** A small laptop server for the hotspot path (`/sync` plus a WebSocket for the dashboard).
- **Simulator.** Fakes devices and scripted scenarios for testing and as a backup demo. Any scripted run is labelled **REPLAY**.

## Going Dark

The whole loop of report, predict and share works with **no internet, no grid power and no mobile signal**:

- **Prediction runs on each device**, not in a cloud, so a tablet on its own still knows what fails next.
- **Offline mesh.** Reports are small append-only events. When two devices meet (Google Nearby Connections over Bluetooth and Wi-Fi), each sends what the other is missing and relays it onward. Every device ends up with the same picture, with no server. Photos are shrunk to fit one Bluetooth message.
- **Tested on real hardware.** A Samsung Galaxy Tab A7 and a Galaxy A14 found each other and connected over the radio with no internet. They exchanged reports in both directions, **including photos**, and a device that had been away caught up automatically when it came back.
- **Navigate, not just communicate: "Go there".** Any report filed with a GPS fix has a **Go there** button. It shows a big arrow and the distance from you to the problem ("Water Pumping Station · 340 m · head north-east"), using only GPS and the phone's compass. It needs no maps, no internet and no signal. It also warns "Vehicles can't reach it: go on foot" when the reporter said so.
- **Hotspot fallback.** A phone hotspot with mobile data **off**, plus a laptop base station. Devices sync over the local network every few seconds. It is still no internet, and the dashboard shows **"No internet in use · LAN only"**.

## Intelligence Evolved: direct → collect → process → analyse → disseminate

| Stage | In Domino |
|---|---|
| **Direct** | **Check requests (tasking).** The control room, or any tablet, asks the field to *"please check Substation South"*. The request travels over the mesh like a report and appears on every device as a task with **Check now**. It shows as **answered** everywhere as soon as someone files a report for that service. Stale reports and unverified ones prompt a check automatically. |
| **Collect** | Field reports on Form CD-1. The details form follows **METHANE**, the UK emergency services' standard incident checklist, in plain words: exact location (GPS), type of problem, hazards, access, number of people affected and casualties. Plus a photo. Device heartbeats are collected too. |
| **Process** | **Source grading.** "How do you know?" is answered *I can see it myself* / *Someone told me* / *Not sure*, and shown as **Seen first-hand / Second-hand / Unconfirmed**. Event logs from many devices are merged and de-duplicated. **Confidence decay**: a report starts to fade after 10 minutes and bottoms out after an hour, so stale information is not over-trusted. |
| **Analyse** | **Corroboration**: each service shows whether its status is **confirmed** by two or more independent devices, rests on **one second-hand report** (unverified), or is **disputed** by another device. Also the cascade engine with a reason for every prediction, Single Points of Failure, Fix This First, what-if, and **Silence as Signal**: a device that stops checking in is itself evidence, so the services it reported on are flagged "possibly failed (inference)". |
| **Disseminate** | Device-to-device mesh to every tablet in range, and the control-room dashboard. **Delivery receipts** show who has each report, so the sender knows it got through. **SITREP** turns the picture into a short report anyone can read out, identical on every device. |

## No Time to Lie: is it real?

In a crisis, rumours cascade like failures. Domino treats every report as **evidence from a source**, not as the truth:

- **Source grading** on every report: seen first-hand, second-hand, or not sure. A photo counts as first-hand.
- **Corroboration** per service: **Confirmed by 2 devices** / **Unverified · second-hand only** / **Disputed: Phone 1 says OK**. A device repeating itself is still one voice.
- **A lone second-hand report doesn't look like fact.** If a failure rests on one second-hand report, the warning is tagged **UNVERIFIED**, the knock-on services are hatched with "if the unverified report is true", and a one-tap **Ask someone to check** sends a check request to the nearest devices.
- **Confidence decay** makes old reports fade, so yesterday's rumour doesn't outlive the facts.

The rumour is defeated on screen: someone files a second-hand "hospital has failed", it shows as **Unverified**, a check is requested, a responder on site reports **OK** with a photo, and the hospital shows **Disputed** until the picture is clear.

## Cold War framing

The Cold War question for civil defence and continuity of government was **"what survives when the lights go out?"**. Domino asks the same question about today's connected infrastructure:

- **Form CD-1**: the field report is styled as a civil-defence form, stamped **REPORTED** when filed.
- **Four-Minute Warning**: the name of the dashboard's countdown panel, after the UK's Cold War attack warning.
- **Teleprinter**: the dashboard's event timeline. The dashboard itself is a control room.

- **Origin story.** In the Cold War, Britain's **Royal Observer Corps posts and civil-defence wardens** reported from the field by telephone and teleprinter, on the assumption that normal networks would fail. Domino is that idea for today, with no wires at all.

*Civil defence for the 2020s.*

## What is real and what is illustrative

- **Real:** the method (dependency map, cascade rule, single points of failure, repair ranking), the offline tool (tablet app, mesh sync, hotspot sync, dashboard, base station), and every prediction, computed live from the reports.
- **Illustrative (made up):** the **Manchester** town, its dependencies and its backup times. They are labelled "fictional, illustrative" in the app. Real use would load real asset data.

## Known limitations

- **Mesh testing.** Proven on two real Android devices (tablet and phone) in both directions, with photos. A three-device relay has only been tested with simulated radios.
- **No identity verification.** Anyone with the app can file a report. Corroboration and check requests weaken false reports, but reports are not signed yet. It is meant for known responders, not the public.
- **Compass accuracy.** "Go there" depends on the phone's GPS and compass. Indoors or near metal the arrow can drift, so it also shows the compass direction in words.
- **Low-resolution photos.** Photos are shrunk to about 11–20 KB so they fit one Bluetooth message.
- **Illustrative data.** Predictions use made-up backup times, not real infrastructure data.

## Future work

- **Signed reports and verified resident reporting**, so the public can contribute without false cascades.
- **LoRa radio** for tiny messages over kilometres.
- **QR-code transfer** between devices with no radio at all.
- **Data mules**: a vehicle or person carrying the log between areas that are cut off.
- **Uncertainty ranges** (run many simulations) instead of single times.
- **Human dependencies**: staff, shift cover and fuel drivers.
- **Real asset data** in place of the illustrative town.

## Run it

See the root `README.md`. In short: `npm install`, then `npm run dev:mobile` (tablet app, open two tabs for two devices), `npm run dev:dashboard` plus `npm run sim` (dashboard), and `npm test`.
