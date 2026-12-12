# Domino: pitch

> **Resilience across a system of systems, even when the systems that would warn you have failed too.**
> Field reports in, cascade predictions out, shared device-to-device with no internet.
> Main challenge: **NCSC Problem Book CP6, "How do we build resilience across a 'system of systems'?"** Also entered for Going Dark, Intelligence Evolved and Most On-Theme (multi-track entry to be confirmed with the organisers).

Every part of this pitch answers CP6. The other tracks are ways Domino does that, not separate stories.

---

## 1. The problem: CP6 in plain words (say this first)
◊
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
| **Anticipate** | Find common single points of failure | **Single Points of Failure:** counts the critical services that ultimately rely on each component. In our demo town, **Substation North sits under 9 of the 10 other critical services.** |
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

## 4. Demo script (under 5 minutes, resilience as the through-line)

Each beat names the resilience goal and the CP6 ask it proves. Say the line in *italics*. Read every number off the screen, not from memory.

**Before you start**
- Dashboard open on the **Overview** lens, with `?silence=70` in the URL so Silence as Signal shows within 70 seconds, not 3 minutes. Devices check in every 60 seconds, so never set it below 60, or healthy devices look silent. Say so if asked.
- Tablet and phone running the app, paired over the mesh, location on, both on the healthy town.
- Airplane mode turns Bluetooth and Wi-Fi off on Android. Turn them back on with airplane mode still on, so the mesh and the hotspot LAN keep working.
- Rehearse once end to end. If you run long, cut in the order at the bottom of this section.

| # | Time | Do | Goal · CP6 ask | Say |
|---|---|---|---|---|
| 1 | 0:00–0:25 | Title slide | Problem | *"CP6 asks how to make a system of systems resilient. Power, telecoms, water and hospitals all depend on each other. When one goes, the rest follow over hours, and the networks you'd use to coordinate go with them."* |
| 2 | 0:25–0:55 | Dashboard **Overview**: healthy fictional Manchester. Point at a power → telecoms link, then **City Hospital** (two supplies), then the **Telephone Exchange** battery | Anticipate · *model dependencies* | *"CP6's first ask is to model how systems depend on each other. Every service knows what it needs. The hospital is fed by Substation North **or** South, so it survives one going down. And every service has a backup: the phone exchange has a battery that lasts two hours. So failures spread over hours, not seconds."* |
| 3 | 0:55–1:15 | **Risk** lens: **Single Points of Failure** | Anticipate · *many systems relying on one component* | *"Before anything breaks, Domino finds the hidden weak point: nine of the ten other critical services rest on Substation North. No single operator sees that."* |
| 4 | 1:15–1:25 | Airplane mode on the tablet and phone, on camera. Point at the dashboard's **No internet in use · LAN only** | Withstand | *"Now we lose the network, as you would in the real thing."* |
| 5 | 1:25–2:05 | Tablet: **Substation North → Not working** on Form CD-1. **REPORTED** stamp. Details: photo, GPS, *How do you know? → I can see it myself*, a hazard. The domino ripple runs. Point at the **backup gauge** under a service on backup, then open **Mobile Mast B** for the **Why?** chain (Substation North → Telephone Exchange → Mobile Mast B). The Telephone Exchange card has no Why? box, because it depends directly on the substation | Withstand · *knock-on risk* | *"One field report, on a form that follows METHANE, the emergency services' checklist. The tablet works out what fails next and when: the water pump now, the care home in an hour, the phone exchange in two. And it shows why: Substation North, then the exchange, then the mobile mast. No black box, all on the device."* |
| 6 | 2:05–2:25 | Phone shows the toast and the same ripple. Tablet shows **✓ Phone 1**. Dashboard shows **Reached N of N devices** (read it off the screen) and a new line on the **teleprinter**. Then turn the phone **off** | Withstand | *"It reached the phone by Bluetooth with no internet, and the reporter can see it arrived. The control room's teleprinter has it too. I'm turning the phone off now: we'll come back to that."* |
| 7 | 2:25–3:05 | Dashboard **Overview**: **Four-Minute Warning**. **Restore** lens: **Fix This First**, read the number, toggle **Now** → **After repairing …**. Then **What-if** on the Telephone Exchange, and exit | Recover · *learn from disaster cascades* | *"CP6's third ask is to learn from natural-disaster cascades. We use two standard ideas from that research: how long each service lasts on its backup, and repairing first whatever saves the most services. Fix this one thing and you save N services in the next 12 hours: here's before, here's after. And a storm or a cyber attack on a substation's control system cascades in exactly the same way, so this is cyber resilience planning too."* |
| 8 | 3:05–3:25 | Dashboard: select **Substation South** → **Request a check from the field**. Tablet: the task appears, **Check now** → **OK**, *I can see it myself*. The dashboard shows the check as answered | Recover | *"The control room can task the field: go and check Substation South. The request travels over the mesh like a report, someone on site answers, and it shows as answered on every device."* |
| 9 | 3:25–3:45 | Tablet: **Say what you see** → *"Telephone exchange is down, I can see it."* Its row shows **Learned: lasts ~…, not 2 h** | Adapt | *"Voice reports work with no internet. The exchange failed sooner than its battery should have allowed, so Domino learns: it lasts about this long, not two hours. Every device learns the same thing from the same log."* |
| 10 | 3:45–4:05 | Dashboard: **Phone 1 silent** in Silence as Signal. Open **SITREP** | Recover | *"The phone that went quiet is itself evidence: the services it reported on are flagged as possibly failed. And one tap gives a situation report you can read out over a radio, identical on every device."* |
| 11 | 4:05–4:25 | Tablet: **Go there** on the Substation North report. Then **It's been fixed** on Substation North. The knock-ons clear on the dashboard | Recover | *"An arrow and a distance to the fault, with no maps and no signal. The crew fixes it, files 'fixed', and everything downstream clears."* |
| 12 | 4:25–4:40 | Close | Whole of CP6 | *"In the Cold War, Royal Observer Corps posts reported from the field because the networks were expected to fail. Domino is that idea today: see the dependencies, anticipate the cascade, and keep working when the networks don't. And the whole town is one file, so any council can bring its own. Civil defence for the 2020s."* |

**If you run long, cut in this order:** the Learned tag in beat 9 (keep voice), Go there in beat 11 (keep "It's been fixed"), What-if in beat 7. Never cut beats 2, 3, 5 or 7: they carry CP6. You have about 20 seconds spare.

**If a question comes up:** show the Cascade lens for any service, or the Reports log with who each report has reached.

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
