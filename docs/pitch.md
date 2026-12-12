# Domino: pitch outline

> Field reports in, cascade predictions out, shared device-to-device with no internet.
> Entered for: Main (NCSC CP6, system of systems), Going Dark, Intelligence Evolved, No Time to Lie, Most On-Theme (multi-track entry to be confirmed with the organisers).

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
- **Check requests (tasking):** the control room or any tablet sends "please check Substation South". It arrives on every device as a task and shows as answered as soon as someone reports.
- **Corroboration:** every service shows **Confirmed by 2 devices**, **Unverified · second-hand only**, or **Disputed**. A failure resting on one second-hand report is marked unverified, not presented as fact.
- **Delivery receipts:** after filing, "✓ Phone 1 · ✓ Control room · ⏳ Tablet 2" ticks live as devices receive the report, even through relays. Devices already tell each other what they have, so this costs no extra connections.
- **SITREP:** one tap turns the picture into a short plain-English situation report (down, next to fail, fix first, unverified, disputed, silent devices). Every device produces the same text from the same log, with no connection.
- **Go there:** a report with GPS gets a big arrow and distance to the problem, using only GPS and the compass. No maps, no internet, no signal.
- **Research link (say it):** time-to-failure with buffers and recovery prioritisation are standard ideas from disaster-cascade and infrastructure-interdependency research. **Cyber line:** a cyber attack on a substation cascades just like a storm, so the same tool supports cyber resilience planning.

## 5. Demo flow (3 min). Same script as plan.md §7
1. **(15 s)** Problem line.
2. **(15 s)** Dashboard: healthy fictional Manchester. Point at **"No internet in use · LAN only"**.
3. **(15 s)** Airplane mode on the tablet, on camera.
4. **(45 s)** On the tablet, tap **Substation North → Not working**. The **REPORTED** stamp lands on Form CD-1. The details form opens: take a **photo**, add the **GPS** fix, answer **"How do you know?" → I can see it myself**. Close it and the **domino ripple** runs through what depends on the substation. The tablet now says what may stop next and when.
5. **(30 s)** The second device shows the "Tablet 1 reported…" toast and the same ripple. The dashboard turns red/amber at the same time. No internet.
6. **(45 s)** On the dashboard: **Four-Minute Warning** countdowns, **Single Points of Failure** (read the number of services relying on Substation North), **Fix This First** with before/after (read the real number off the screen). **What-if**: break the Telephone Exchange too. *(If time: turn off the second device and show Silence as Signal.)*
7. **(30 s) Direct and verify.** On the dashboard, select Substation South and click **Request a check from the field**. The phone shows the **CHECK REQUEST** strip; tap **Check now**, file it, and the dashboard shows the task **answered**. If the answer was second-hand, it shows **Unverified** and the knock-on services are hatched: "we don't treat one rumour as fact".
8. **(15 s) Go there.** In the phone's Reports log, tap **Go there** on a located report. The arrow and distance appear, with no internet.
9. **(15 s) Disseminate.** Point at the tablet's receipt line (**✓ Phone 1 · ✓ Control room**), then tap **SITREP** on the dashboard: the same report every device would read out.
10. **(15 s)** Close on the five intelligence stages and the Cold War line.

## 6. Intelligence Evolved: the five stages, on screen
| Stage | In Domino |
|---|---|
| Direction | **Check requests**: the control room or a tablet asks the field to check a service; the request shows as answered when someone reports |
| Collection | Field reports on Form CD-1 following **METHANE** (photo, GPS, hazards, casualties, access), plus device heartbeats |
| Processing | **Source grading** (first-hand / second-hand / unconfirmed), merging and de-duplicating event logs from many devices, confidence decay |
| Analysis | **Corroboration** (confirmed / unverified / disputed), cascade engine, single points of failure, Fix This First, what-if, Silence as Signal |
| Dissemination | Mesh sharing device-to-device, the control-room dashboard, **delivery receipts** (who has each report) and a one-tap **SITREP**, identical on every device |

## 7. Going Dark
The full loop (report, predict, share) works with no internet, no grid and no mobile signal. **Proven on two real devices**: tablet ↔ phone over Bluetooth / Wi-Fi Direct, in both directions, with photos. **Navigate as well as communicate:** "Go there" points you to a reported problem with GPS and the compass only. Prediction runs on each device, not in a cloud. Fallback path: a phone hotspot with mobile data off and a laptop base station. That is still no internet.

## 7b. No Time to Lie
Rumours cascade like failures. Every report carries its source (first-hand / second-hand / unsure), and every service shows whether it is **confirmed** by independent devices, **unverified**, or **disputed**. One second-hand voice is never shown as fact: it's hatched, tagged unverified, and a check is one tap away.

## 8. Cold War framing
- Civil defence and continuity of government: the Cold War question was "what survives when the lights go out?"
- The report form is **Form CD-1**, the countdown board is the **Four-Minute Warning**, the timeline is a **teleprinter**, and the dashboard is a control room.
- Origin story: Britain's Cold War **Royal Observer Corps posts and civil-defence wardens** reported from the field by telephone and teleprinter because the networks were expected to fail. Domino is that idea with no wires at all.
- "Civil defence for the 2020s."

## 9. Honesty: what is real and what is illustrative
- **Real:** the engine, the offline sync, the apps, and the predictions computed live from reports.
- **Illustrative:** the Manchester town, its dependencies and its backup times are made up, and labelled as such.
- Any scripted run is labelled **REPLAY** and never presented as live.

## 10. Known limitations (say them if asked)
- Device-to-device mesh: proven on two real devices (tablet ↔ phone, photos included). A three-device relay is only tested with simulated radios. The hotspot path is the tested fallback.
- Reports are not signed yet: corroboration and check requests weaken false reports, but anyone with the app can report. It is a tool for known responders.
- Photos are shrunk to about 11–20 KB to fit one Bluetooth message, so they are low resolution by design.
- Predictions use illustrative backup times, not real infrastructure data.

## 11. Future work
Signed reports and verified resident reporting, LoRa radio, QR-code transfer, data mules, uncertainty ranges, human dependencies (staff, fuel drivers), real asset data.
