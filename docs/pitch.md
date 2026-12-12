# Domino: pitch outline

> Field reports in, cascade predictions out, shared device-to-device with no internet.
> Entered for: Main (NCSC CP6, system of systems), Going Dark, Intelligence Evolved, Most On-Theme.

## 1. Problem (15 s)
- When the power goes, everything else falls like dominoes: water pumps, mobile masts, traffic control, hospitals on generators.
- Each operator sees only its own network. Nobody sees **what fails next, or when**, and once the phones die, nobody can share what they do know.
- NCSC CP6 asks how to build resilience across a "system of systems": model the dependencies, understand knock-on risk and shared weak points, and learn from natural-disaster cascades.

## 2. Who it is for
- **Council staff, utility crews and volunteer responders**: known people with a tablet, out in the field during an outage. The control room watches one dashboard.
- Main persona: **a council emergency planner during a storm** that has taken out power and phone signal.
- **Not residents, yet.** Anyone with the app can file a report and there is no verification, so one false report could trigger a false cascade. Opening it to the public needs signed reports and verified reporting first (future work).

## 3. What it does (one sentence)
A tablet app where a responder files "OK / Problems / Not working" for a service in a couple of taps. The prediction of what fails next, and how soon, updates at once, and the report spreads device-to-device with no internet. A control-room dashboard shows the whole town, the weak spots and what to fix first.

## 4. How it works (keep it explainable)
- **Dependency map:** services, what each needs, and how long each survives on backup (battery, generator, tank). Supports "needs A OR B", such as a hospital fed by two substations.
- **Cascade engine:** one simple, transparent rule. A service fails when something it needs has fully gone, plus its backup time. Every prediction comes with its reason: *"Because Substation North is not working, the Water Pump may stop in about 2 h."* It runs on the tablet in under 5 ms.
- **Report form (Form CD-1), following METHANE:** filing is one tap and lands with a **REPORTED** stamp. An optional details form follows: photo, GPS location, how you know, hazards, people affected, anyone hurt and vehicle access. These are the questions of **METHANE**, the UK emergency services' standard incident checklist, in plain words.
- **Source grading ("How do you know?"):** every report can say *I can see it myself* / *Someone told me* / *Not sure*. It is shown as **Seen first-hand / Second-hand / Unconfirmed**, so the control room knows how far to trust it.
- **Risk finder (dashboard):** counts how many critical services ultimately rely on each component. That is the shared weak point CP6 warns about.
- **Fix This First (dashboard):** which single repair saves the most services in the next 12 hours, with a before/after view.
- **What-if (dashboard):** break something hypothetically and see what would follow. It never changes the real picture.
- **Offline mesh:** reports are tiny append-only events. Devices swap what the other is missing whenever they meet (Bluetooth / Wi-Fi via Nearby Connections), relay for each other and always end up with the same picture. No server, no internet. Fallback: a phone hotspot with mobile data off and a laptop base station.
- **Confidence decay:** a report starts to fade after 10 minutes and bottoms out after an hour, so stale information is not trusted.
- **Silence as Signal:** a device that stops checking in is itself evidence. The services it was reporting on are shown as "possibly failed (inference)".

## 5. Demo flow (3 min). Same script as plan.md §7
1. **(15 s)** Problem line.
2. **(15 s)** Dashboard: healthy fictional Manchester. Point at **"No internet in use · LAN only"**.
3. **(15 s)** Airplane mode on the tablet, on camera.
4. **(45 s)** On the tablet, tap **Substation North → Not working**. The **REPORTED** stamp lands on Form CD-1. The details form opens: take a **photo**, add the **GPS** fix, answer **"How do you know?" → I can see it myself**. Close it and the **domino ripple** runs through what depends on the substation. The tablet now says what may stop next and when.
5. **(30 s)** The second device shows the "Tablet 1 reported…" toast and the same ripple. The dashboard turns red/amber at the same time. No internet.
6. **(45 s)** On the dashboard: **Four-Minute Warning** countdowns, **Single Points of Failure** (read the number of services relying on Substation North), **Fix This First** with before/after (read the real number off the screen). **What-if**: break the Telephone Exchange too. *(If time: turn off the second device and show Silence as Signal.)*
7. **(15 s)** Close on the four intelligence stages and the Cold War line.

## 6. Intelligence Evolved: the four stages, on screen
| Stage | In Domino |
|---|---|
| Collection | Field reports on Form CD-1 following **METHANE** (photo, GPS, hazards, casualties, access), plus device heartbeats |
| Processing | **Source grading** (first-hand / second-hand / unconfirmed), merging and de-duplicating event logs from many devices, confidence decay |
| Analysis | Cascade engine, single points of failure, Fix This First, what-if, Silence as Signal |
| Dissemination | Mesh sharing device-to-device, and the control-room dashboard |

## 7. Going Dark
The full loop (report, predict, share) works with no internet, no grid and no mobile signal. Prediction runs on each device, not in a cloud. Fallback path: a phone hotspot with mobile data off and a laptop base station. That is still no internet.

## 8. Cold War framing
- Civil defence and continuity of government: the Cold War question was "what survives when the lights go out?"
- The report form is **Form CD-1**, the countdown board is the **Four-Minute Warning**, the timeline is a **teleprinter**, and the dashboard is a control room.
- "Civil defence for the 2020s."

## 9. Honesty: what is real and what is illustrative
- **Real:** the engine, the offline sync, the apps, and the predictions computed live from reports.
- **Illustrative:** the Manchester town, its dependencies and its backup times are made up, and labelled as such.
- Any scripted run is labelled **REPLAY** and never presented as live.

## 10. Known limitations (say them if asked)
- Device-to-device mesh: see todo.md Lane 1.1 for the real two-device test result. The hotspot path is the tested fallback.
- No verification yet: anyone with the app can report. It is a tool for known responders.
- Photos are shrunk to about 11–20 KB to fit one Bluetooth message, so they are low resolution by design.
- Predictions use illustrative backup times, not real infrastructure data.

## 11. Future work
Signed reports and verified resident reporting, LoRa radio, QR-code transfer, data mules, uncertainty ranges, human dependencies (staff, fuel drivers), real asset data.
