# Domino: pitch outline (draft)

> Field reports in, cascade predictions out, shared device-to-device with no internet.
> Entered for: Main (NCSC CP6, system of systems), Going Dark, Intelligence Evolved, Most On-Theme.

## 1. Problem (15 s)
- When the power goes, everything else falls like dominoes: water pumps, mobile masts, traffic control, hospitals on generators.
- Each operator sees only its own network. Nobody sees **what fails next, or when**, and once the phones die, nobody can share what they do know.
- NCSC CP6 asks: how do we build resilience across a "system of systems"? Model the dependencies, understand knock-on risk and shared weak points, learn from natural-disaster cascades.

## 2. User (one clear person)
- **A council emergency planner during a storm** that has taken out power and phone signal. Field staff carry tablets; the control room watches one screen.
- One line for the rest: utility operators, hospitals and care providers, responders and volunteer groups, remote communities, exercise planners, cyber resilience teams.

## 3. What it does (one sentence)
A tablet app where anyone can report "this is working / failing" in three taps, which instantly predicts what fails next and how soon, and shares the picture device-to-device with no internet, plus a control-room dashboard showing the whole town.

## 4. How it works (keep it explainable)
- **Dependency map:** services, what each needs, how long it survives on backup (battery, generator, tank). Supports "needs A OR B" (a hospital with two substations).
- **Cascade engine:** a simple, transparent rule. A service fails when any thing it needs has fully gone, plus its backup time. Every prediction comes with a reason: *"Hospital fails in 15 h: Substation North → Water Pump → Water Tower (3 h tank) → Hospital (12 h generator)."* Runs on the tablet in under 5 ms.
- **Risk finder:** counts how many critical services ultimately rely on each component. *"9 critical services rely on Substation North."* That is the shared weak point CP6 warns about.
- **Restoration planner:** "fix this first": which single repair saves the most services in the next 12 hours, with a before/after view.
- **Offline mesh:** reports are tiny append-only events; devices swap what the other is missing whenever they meet (Bluetooth / Wi-Fi Direct), relay for each other, and always converge on the same picture. No server, no internet.
- **Confidence decay:** reports fade after 10 minutes so stale information is not trusted.
- **Silence as Signal (if built):** a device that stops checking in is itself evidence; its area is shown as "possibly failed (inference)".

## 5. Demo flow (3 min). See plan.md section 7
1. Problem line.
2. Healthy fictional Manchester on the dashboard; "No internet in use".
3. Airplane mode on the tablet, on camera.
4. Tap Substation North → Failed. Countdowns appear. Weak-spot warning. What-if: break the Telephone Exchange too.
5. Phone shows "Received from Tablet 1"; dashboard updates. No internet.
6. "Fix Substation North first: saves N services" (read the real number). Before/after.
7. Close on the four intelligence stages and the Cold War line.

## 6. Intelligence Evolved: the four stages, on screen
| Stage | In Domino |
|---|---|
| Collection | Field reports and device heartbeats |
| Processing | Merging and de-duplicating event logs from many devices; confidence decay |
| Analysis | Cascade engine, risk finder, restoration planner, silence inference |
| Dissemination | Mesh sharing device-to-device and the control-room dashboard |

## 7. Going Dark
The full loop (report, predict, share) works with no internet, no grid and no mobile signal. Prediction runs on each device, not in a cloud. Fallback demo path: a phone hotspot with mobile data off, which is still no internet.

## 8. Cold War framing
- Civil defence and continuity of government: the Cold War question was "what survives when the lights go out?"
- The countdown board is the **Four-Minute Warning**; the timeline is a teleprinter; the dashboard is a control room.
- "Civil defence for the 2020s."

## 9. Honesty: what is real and what is illustrative
- **Real:** the engine, the offline sync, the apps, the predictions computed live from reports.
- **Illustrative:** the Manchester town, its dependencies and backup times are fictional and labelled as such. Users can enter their own services.
- Any scripted run is labelled **REPLAY** and never presented as live.

## 10. Future work (from the cut list)
Signed reports, LoRa tiny messages, QR-code transfer, data mules, uncertainty ranges (many simulations), degraded states, human dependencies (staff, fuel drivers), generator allocator, need-to-know views.
