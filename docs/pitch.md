# Domino: pitch

> **Resilience across a system of systems, even when the systems that would warn you have failed too.**
> Field reports in, cascade predictions out, shared device-to-device with no internet.
> Main challenge: **NCSC Problem Book CP6, "How do we build resilience across a 'system of systems'?"** Also entered for Going Dark, Intelligence Evolved, No Time to Lie and Most On-Theme (multi-track entry to be confirmed with the organisers).

Every part of this pitch answers CP6. The other tracks are ways Domino does that, not separate stories.

---

## 1. The problem: CP6 in plain words (say this first)

CP6 sits in the NCSC's cyber-physical chapter, which covers critical national infrastructure and the operational technology that runs it. Our reading of the problem:

- **No service stands alone.** Mobile masts need power. The grid needs telecoms to be controlled. Hospitals need power, water and transport. Together they form a *system of systems*.
- **So failures cascade.** One failure spreads to services owned by different organisations, **over hours, not seconds**, as batteries, generators and tanks run down.
- **Nobody owns the whole picture.** Each operator sees only its own network. The dependencies between them are where the risk sits, and nobody is looking there.
- **Shared weak points are invisible.** Many "independent" services can rely on the same single component without anyone knowing.
- **The cause can be cyber or physical.** A storm and a cyber attack on a substation cascade in the same way. The resilience question is the same.

We built Domino around three concerns:

1. **Model the dependencies.**
2. **Understand knock-on risk, including common single points of failure.**
3. **Learn from natural-disaster cascade research.**

> ⚠️ These three come from our challenge brief. **Check the wording on the NCSC CP6 page before quoting it on a slide.** On stage, say "CP6 asks how to build resilience across a system of systems", which is the exact title.

**The twist we add:** the moment a cascade hits is the moment the phones, mobile data and internet go too. A resilience tool that needs the network fails with everything else. **Domino keeps working with no network at all.**

**Line to say:** *"CP6 asks how to make a system of systems resilient. You can't defend what you can't see, and you can't see it if your tools die with the grid. Domino shows what fails next, and when, from people on the ground, with no internet at all."*

---

## 2. What resilience means here, and where Domino delivers it

We use the four standard cyber-resilience goals: **anticipate, withstand, recover, adapt** (NIST SP 800-160 Vol. 2). Every Domino feature maps to one of them.

| Resilience goal | What CP6 needs | What Domino does (all on screen) |
|---|---|---|
| **Anticipate** | See the dependencies between sectors | **Dependency map** across power, telecoms, water, health, transport and fuel. Supports "needs A *or* B", for example a hospital fed by two substations. |
| **Anticipate** | Find common single points of failure | **Single Points of Failure:** counts the critical services that ultimately rely on each component. In our demo town, **Substation North sits under 9 of the 12 other critical services.** |
| **Anticipate** | Test "what if" before it happens | **What-if:** break any component hypothetically and see the cascade, without touching the live picture. Useful for planning and exercises. |
| **Withstand** | Know how long you have | **Cascade engine with backup timing:** every service has its backup (battery, generator, tank). The tablet says *"Telephone Exchange may stop in about 2 h"*, shows a **draining backup gauge**, and the **Four-Minute Warning** board counts down. |
| **Withstand** | Explain the knock-on chain | **Why? chain:** every prediction shows its cause, for example *Substation North → Telephone Exchange → Mobile Mast A*. Transparent, not a black box. |
| **Withstand** | Keep sharing during the failure | **Offline mesh:** devices swap reports directly over Bluetooth / Wi-Fi Direct, relay for each other and converge on the same picture. **No internet, no server, no mobile signal.** |
| **Recover** | Restore in the right order | **Fix This First:** which single repair saves the most services in the next 12 hours, with before/after. A **Restored** report clears the knock-on services downstream. |
| **Recover** | Get people to the problem | **Go there:** arrow and distance to a reported fault using only GPS and the compass. **Check requests** task the field: *"please check Substation South"*. |
| **Adapt** | Learn from real behaviour | **Self-correcting predictions:** when a service actually fails sooner or later than its backup time predicted, Domino updates the estimate: *"Telephone Exchange lasts about 1 hour, not 2 hours."* |
| **Adapt** | Don't let bad information cascade | **Source grading and corroboration:** confirmed / unverified / disputed. One second-hand report is never shown as fact. |

**Natural-disaster research link (say it):** time-to-failure with buffers, interdependency graphs and restoration prioritisation are standard ideas in disaster-cascade and infrastructure-interdependency research. Domino turns them into a field tool.

---

## 3. Who it is for

- **Main persona: a council emergency planner** during a storm or cyber incident that has taken out power and phone signal. The control room watches one dashboard. **Field staff, utility crews and volunteer responders** carry a tablet or phone.
- **Utility operators** see how *their* failure spreads into *other* sectors. That cross-sector view is exactly CP6's gap.
- **Not residents, yet.** Reports are not signed, so the public would need verified reporting first (future work).

---

## 4. Demo script (3 minutes, resilience as the through-line)

Each beat names the resilience goal it proves. Say the line in *italics*.

| # | Time | Do | Resilience goal | Say |
|---|---|---|---|---|
| 1 | 0:00–0:20 | Title slide | Problem | *"CP6 asks how to make a system of systems resilient. Power, telecoms, water and hospitals all depend on each other. When one goes, the rest follow, and the networks you'd use to coordinate go with them."* |
| 2 | 0:20–0:35 | Dashboard: healthy fictional Manchester. Point at **Single Points of Failure** | Anticipate | *"Before anything breaks, Domino shows the hidden weak point: nine critical services rest on one substation."* |
| 3 | 0:35–0:45 | Airplane mode on the tablet, on camera | Withstand | *"Now we lose the network, as you would in the real thing."* |
| 4 | 0:45–1:25 | Tablet: **Substation North → Not working**. REPORTED stamp, photo, GPS, *How do you know? → I can see it myself*. The domino ripple runs. Open a knock-on service: gauge and **Why?** chain | Withstand | *"One field report, and the tablet works out what fails next and when: the water pump stops now, the care home in an hour, the phone exchange in 2, the water tower in 3. It shows why, and how much backup is left. All on the device."* |
| 5 | 1:25–1:45 | The phone shows the toast and the same ripple. The tablet shows **✓ Phone 1** | Withstand | *"It reached the phone by Bluetooth with no internet, and the reporter knows it arrived."* |
| 6 | 1:45–2:15 | Dashboard: **Four-Minute Warning**, **Fix This First** (read the number off the screen), **What-if** on the Telephone Exchange | Recover | *"The control room doesn't just see damage. It sees the order to fix things that saves the most services."* |
| 7 | 2:15–2:35 | **Request a check** on Substation South. Phone: **Check now**, report second-hand. It shows **Unverified**, hatched | Adapt | *"We task the field, and we don't let one rumour cascade: second-hand stays unverified until it's confirmed."* |
| 8 | 2:35–2:50 | **SITREP** on the dashboard; **Go there** on the phone | Recover | *"A situation report every device produces identically, and an arrow to the fault with no maps and no signal."* |
| 9 | 2:50–3:00 | Close | Whole of CP6 | *"Resilience across a system of systems means seeing the dependencies, anticipating the cascade, and still working when the networks don't. That's Domino: civil defence for the 2020s."* |

**If there's time or a question:** turn the phone off to show **Silence as Signal** (a device that stops checking in is itself evidence). Speak a report with **offline voice** ("Substation South is down, I can see it"). Show a **learned** backup time.

---

## 5. How it works (keep it explainable)

- **One transparent rule.** A service fails when something it needs has fully gone, after its backup time runs out. "Needs A or B" is supported. Every prediction carries its cause chain. It runs on the tablet in under 5 ms. There is no black box to trust, which matters for critical infrastructure.
- **Reports are tiny append-only events.** Devices swap only what the other is missing, and merging is always safe, so every device ends up with the same picture. A big Bluetooth message holds about 24 KB; photos are shrunk to fit.
- **Report form (Form CD-1) follows METHANE**, the UK emergency services' incident checklist: photo, GPS, how you know, hazards, people affected, injuries, access. All optional; filing takes one tap. **Offline voice** works with no internet.
- **Confidence decay:** reports fade after 10 minutes and bottom out after an hour, so stale information isn't trusted.
- **Delivery receipts and SITREP** run off the same log, so they cost no extra connections.
- **Fallback:** a phone hotspot with mobile data off and a laptop base station. It is still no internet.

---

## 6. The other tracks: each one is part of the resilience story

| Track | How it serves CP6 |
|---|---|
| **Going Dark** | Resilience has to survive the failure it measures. Report, predict and share all work with no internet, grid or signal. **Proven on two real devices** (tablet ↔ phone over Bluetooth / Wi-Fi Direct, both ways, with photos). |
| **Intelligence Evolved** | Resilience needs a full intelligence cycle. **Direction:** check requests. **Collection:** METHANE reports, voice, heartbeats. **Processing:** source grading, merging, decay. **Analysis:** cascade engine, corroboration, single points of failure, Fix This First, self-correcting predictions. **Dissemination:** mesh, dashboard, receipts, SITREP. |
| **No Time to Lie** | Misinformation cascades like a failure. Source grading and corroboration stop one false report from triggering a false cascade. |
| **Most On-Theme (Cold War)** | Britain's Royal Observer Corps and civil-defence wardens reported from the field because the networks were expected to fail. That is the original resilience question, "what survives when the lights go out?" Hence **Form CD-1**, the **Four-Minute Warning** board and the teleprinter feed. |

---

## 7. Resilience Q&A (likely judge questions)

- **"How is this different from a GIS dashboard?"** A dashboard shows what is down. Domino predicts **what goes down next and when**, across sectors, and it keeps working when the network that feeds a dashboard is gone.
- **"Where does the dependency data come from?"** In the demo, an illustrative town (labelled as such). For real use, from operators' asset registers and local resilience forum risk registers. The format is a plain JSON file, so you can bring your own town.
- **"Is this cyber?"** Yes. CP6 is in the NCSC's cyber-physical chapter. A cyber attack on substation control systems cascades exactly like a storm. Domino models the consequences, whatever the cause, and doesn't depend on the infrastructure under attack.
- **"Isn't Domino itself a single point of failure?"** No. There is no server. Every device holds the full log and runs the engine. Lose any device, including the control room, and the others carry on. Silence as Signal turns a lost device into information.
- **"What if someone files a false report?"** It is graded and shown as unverified until a second device confirms it. Check requests make verification one tap. Signed reports are next.
- **"Why trust the timings?"** Each one is shown with its cause and confidence, and it corrects itself from observed failures. The real values would come from operators.

---

## 8. Honesty: what is real and what is illustrative

- **Real:**
  - the engine, offline sync and both apps;
  - predictions computed live from reports;
  - the two-device mesh;
  - offline voice;
  - self-correcting predictions.
- **Illustrative:** the Manchester town, its dependencies and its backup times are made up, and labelled as such.
- Any scripted run is labelled **REPLAY** and never presented as live.

## 9. Known limitations (say them if asked)

- **Mesh testing:** a three-device relay is tested only with simulated radios. The hotspot path is the tested fallback.
- **Unsigned reports:** reports are not signed yet, so Domino is a tool for known responders.
- **Photos:** they are low resolution by design (about 11–20 KB, one Bluetooth message).
- **Timings:** predictions use illustrative backup times, not real infrastructure data.

## 10. Future work

- Signed reports and verified resident reporting.
- Transport: LoRa radio, QR-code transfer and data mules.
- Uncertainty ranges on timings.
- Human dependencies (staff, fuel drivers).
- Real asset data, imported from local resilience forum risk registers.
