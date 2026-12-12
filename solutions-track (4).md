# SpyHack 2026: Solutions Track and Side Challenges (with prizes)

## Hackathon theme: "A Blast from the Past" (the Cold War)
- SpyHack's first-ever theme. The whole event is skinned around the Cold War: spies, intelligence, codes and espionage.
- The challenge names are Cold War and spy-film puns ("From Manchester With Love", "No Time to Lie", "Going Dark", "Tinker, Tailor, Analyst, Spy").
- There is a "Most On-Theme Submission" prize (prize not shown on the slides), so leaning into the Cold War framing where it fits naturally can help. Do not give up substance for it.

## Main challenge: From Manchester With Love
- Solve a problem in the NCSC research problem book (https://www.ncsc.gov.uk/collection/problem-book). Which problems count and the judging criteria were not on the slides.
- 1st: 5 x CTI Practitioner courses (249 GBP each) + SpyHack T-shirts
- 2nd: 5 x Anatomy of Disinformation courses (189 GBP each)
- 3rd: 100 GBP
- Cash is the team total, not per person.

### NCSC problem book: all problems (23)
Source: https://www.ncsc.gov.uk/collection/problem-book. The slides don't say which of these count, so any of them is a candidate.

**Cross-cutting (CC)**
- CC1: How can we build systems we can trust?
- CC2: How do we make system security assessments more data driven?
- CC3: How do we create and adopt meaningful measures of cyber security?
- CC4: How do we make phishing a thing of the past?
- CC5: How can we accelerate the adoption of modern security mitigations into OT?
- CC6: How do we incentivise secure by design technology?

**Hardware security (HW)**
- HW1: How do our devices physically behave?
- HW2: How do we know that we can trust our devices?
- HW3: Which device architectures help us improve security further up the stack?
- HW4: How do we integrate secure devices so they contribute to security at the system level?

**Cyber-physical (CP)**
- CP1: How do we build security for systems with long operational lives?
- CP2: How do we incentivise better security for cyber-physical systems?
- CP3: How can we understand the security of a wide variety of cyber-physical assets?
- CP4: How do we have confidence in the security of a cyber-physical system?
- CP5: How can we make use of emerging technologies in a secure way within cyber-physical systems?
- CP6: How do we build resilience across a "system of systems"?

**AI in cyber security (AI)**
- AI1: How can organisations re-design cyber defence workflows?
- AI2: How can AI agents reliably help defenders?
- AI3: How can AI strengthen threat detection, triage and incident response?
- AI4: How should autonomous cyber defence systems be evaluated and assured?
- AI5: How can individual AI and machine learning systems be secured throughout their lifecycle?
- AI6: How do we secure current and future AI ecosystems?
- AI7: How can data-driven methods improve cyber security at national scale?

Each problem has its own page, e.g. https://www.ncsc.gov.uk/collection/problem-book/cross-cutting/cc4-make-phishing-thing-past. Older editions: https://www.ncsc.gov.uk/collection/problem-book/previous-problem-books

## Side challenges

### Going Dark
- Build a de-centralised system to help people navigate and communicate when there is no internet, power or signal.
- 1st: 5 x Anatomy of Disinformation courses (189 GBP each)
- 2nd: 200 GBP

### No Time to Lie
- Create a tool that helps decide whether something is real or not and defeats disinformation.
- 1st: 5 x Anatomy of Disinformation courses (189 GBP each)
- 2nd: 200 GBP

### Intelligence Evolved
- Create a tool that aids the different stages of the intelligence process.
- 1st: 200 GBP
- 2nd: 100 GBP

## Chosen main challenge: CP6, resilience across a "system of systems"
Working name: **Domino**. One build, entered as the main challenge and as the two side challenges Going Dark and Intelligence Evolved. Confirm with an organiser that one project may be entered in more than one challenge.

### 1. The problem in plain English
Modern life runs on services that depend on each other. Mobile phones need power. Power stations need telecoms to be controlled. Hospitals need both, plus water and transport for staff and supplies. If one service fails, the failure can spread to the others like falling dominoes. This is called a cascading failure.

NCSC problem CP6 asks: how do we make this whole tangle of connected systems resilient? The three things it cares about are (1) modelling how systems depend on each other, (2) understanding the risk of knock-on failures, including when many systems rely on the same single component, and (3) borrowing ideas from natural-disaster research, where cascades are already well studied.

### 2. What we build, in one sentence
An app on a tablet that lets people in the field record which services are working or failing, instantly predicts what will fail next and how soon, and shares that picture with other devices without needing the internet, plus a web dashboard that shows the whole situation on one screen.

### 2b. Who uses it (use cases)
"In the field" means people on the ground at the actual locations (for example an engineer at a substation or a volunteer walking the town), as opposed to the control room. Field users report with the tablet. The control room watches the combined picture on the web dashboard. In the demo, the tablet is the field worker and the laptop dashboard is the control room.

- **Local councils and emergency planners (main user):** after a storm, flood or power cut they need to know which services are down and which will fail next. Staff on the ground use tablets, the control room uses the dashboard.
- **Utility and infrastructure operators (power, water, telecoms):** each company only sees its own network. Domino shows how a failure in one sector, such as a substation, spreads into another, such as water or mobile masts.
- **Hospitals and care providers:** how long until power, water or supplies run out, and which dependency is the weakest. The countdown board is built for this.
- **Emergency responders and volunteer groups (for example Red Cross, mountain rescue, community resilience groups):** a shared picture with no internet. Each person reports what they see and every device ends up with the same view.
- **Remote or low-connectivity places (islands, rural areas, disaster zones, event sites):** signal is lost regularly, so offline sync is the main point.
- **Training and exercises:** planners run what-if scenarios and tabletop drills to find weak points before a real incident.
- **Cyber and national resilience teams:** a cyber attack on one system can cascade like a storm can, so the same tool supports planning for attacks as well as accidents. This ties it to the NCSC problem.

**Pitch tip:** lead with one clear user, a council emergency planner during a storm that takes out power and phone signal, and mention the others in one line.

### 3. A walk-through (the story judges will see)
1. A town has a few critical services: a power substation, a mobile mast, a water pump, a hospital, a fuel depot, a road bridge. Some depend on others (the water pump needs power, the hospital needs power and water, the mast needs power and a backup battery that lasts a few hours).
2. The power substation goes down. A person types or taps "Substation: failed" on the tablet.
3. The app instantly shows what is likely to fail next and when: the water pump stops immediately, the mobile mast runs on battery for about 4 hours then dies, the hospital runs on a generator for 12 hours. A countdown appears on each.
4. The app highlights hidden weak spots: "Three critical services all depend on this one substation. That is a single point of failure."
5. Now the internet and mobile signal are gone. The tablet still works and passes the updated picture to nearby devices (another tablet, a phone) by Bluetooth/Wi-Fi Direct, device to device.
6. The web dashboard (on a laptop acting as base station) shows the live map, the failed services in red, the predicted failures in amber with countdowns, and which devices have gone quiet.
7. The twist, "Silence as Signal": if a device that was reporting regularly suddenly goes silent, the app treats the silence itself as evidence. It guesses which area or service has probably failed and adds that to the model, even though no one reported it.

### 4. The pieces, explained simply
**A. The dependency map (the "model").**
A list of services and which ones each depends on. It is drawn as a network of dots (services) and arrows (depends on). Each service also has a "how long can it survive without help" number, for example the mast's battery lasts 4 hours. We start with a ready-made example town so the app is useful immediately, and users can add or edit services.

**B. The cascade engine (the "brain").**
A simple rule-based calculation, not deep AI. When a service fails, it walks along the arrows and asks of each dependent service: does it have a backup, and how long does the backup last? It outputs "will fail at time X". It runs on the tablet in well under a second. Because it is simple, you can explain every prediction ("the pump fails because it needs the substation and has no backup"), which judges and laymen both trust.

**C. The risk finder (single points of failure).**
It counts how many critical services ultimately rely on each component. Any component many things rely on is flagged as high risk. This directly answers the NCSC point about common components creating shared weakness.

**D. The field app (tablet).**
Big, simple screens: a map or list of services with green, amber or red status; a one-tap "report failure / restored" button; a "what happens next" panel with countdowns; an "alerts and weak spots" list. It stores everything on the device so it works with no connection.

**E. The mesh (Going Dark).**
Devices near each other swap updates directly (Android's Nearby Connections, which uses Bluetooth and Wi-Fi Direct). Each update is a small message such as "substation failed at 14:02, reported by device 2". Devices keep any messages they have not delivered and pass them on when they meet another device. Two devices that report different things simply merge their lists, so nothing needs a central server.

**F. Silence as Signal (the original twist).**
Every device has a regular "I'm alive" heartbeat. If devices that normally report from an area stop appearing, the app marks that area as "unknown, possibly failed", raises its risk and runs the cascade model as if that area's service might be down. It shows this as a lower-confidence prediction, clearly labelled as an inference.

**G. The web dashboard (monitoring).**
A browser page with: the dependency network with live colours; a countdown list of predicted failures; a "single points of failure" panel; a device list with last seen times; and a timeline of events. It reads from one device or laptop that is part of the mesh, so it works with no internet too. When internet is available it can be opened from anywhere.

### 4b. Feature scope (merged with teammate's list)
Core means build it. Stretch means only if core is working. Cut means do not build.

**Core**
- Cascade mapper: field reports update a live dependency graph that predicts what fails next.
- Countdown board: how long each service has left on battery, fuel or water.
- Time delays: each service survives a set time without help (a mast a few hours, a hospital longer).
- What-if mode: tap any node to "break" it and see the result. Also the way to run the demo.
- Single points of failure and shared components: highlight the nodes whose loss does the most damage, and services relying on the same supplier or router.
- Store-and-forward sync: tablets pass updates on whenever they meet.
- Confidence decay: old reports visibly fade, so stale information is not trusted.
- Fictional Manchester scenario with 10 to 15 nodes: a substation failure spreading to water, telecoms and transport. Dependencies and backup times are illustrative.
- Control-room look: Cold War style map with teleprinter-style alerts.

**Stretch (in this order)**
1. Restoration planner: ranks which repair brings back the most services. Gives the story an action step (something breaks, you see what is next, you act).
2. Before and after: show the outcome with and without the recommended action.
3. Silence as Signal: a device going quiet is treated as evidence an area has failed, shown as a lower-confidence prediction.
4. AND/OR dependencies: a site fails only if both its main and backup supplies go.
5. Conflict view: show when two reports about a node disagree.

**Cut unless everything above is done**
Generator allocator, hidden dependency detector, uncertainty ranges (many simulations), degraded states, human dependencies, tabletop game, data mules, QR transfer, LoRa tiny messages, battery-saver mode, paper fallback, signed reports, need-to-know views.
Mention a few of the cut ideas as "future work" in the write-up so judges see the vision.

**Agree first:** the data format (nodes, links, delays, reports) before anyone starts, so engine, dashboard and tablet app all fit together.

### 4c. How a report is logged on the Android app (designed to be obvious)
Principle: a stressed person with no training should file a report in under 5 seconds, with no typing and no account.

**First launch (10 seconds, once):** the app asks only for a device name (for example "Tablet 1, Substation team"). There is no password and no sign-in. Everything else is automatic.

**Main screen:** a map (or a simple list, with a toggle) of all services. Each one is a large coloured tile: green working, amber struggling, red failed, grey unknown or old report. A top status bar always shows: Offline or Online, how many devices are nearby, and "last synced 12 seconds ago".

**Filing a report (3 taps):**
1. Tap a service tile (for example "Water pump").
2. A bottom sheet opens with three huge buttons: Working, Struggling, Failed. Optional extras below: "Backup running?" Yes/No, and a "Restored" button for repairs.
3. Tap one. Done. The time, device and place are added automatically.

The tile changes colour at once, and the "what happens next" countdowns update on the same screen. A banner says "Saved. Will send to other devices when nearby" and an Undo button stays for 10 seconds.

**Extras that keep it easy:**
- Optional one-line note, never required. Quick-pick phrases (for example "flooded", "no fuel", "smoke seen") instead of typing.
- Unknown service: an "Add service" button with a short form, only if time allows.
- Each tile shows how old the last report is, and fades as it ages (confidence decay), so users know what to refresh.
- Plain words only: no jargon like "node" or "dependency" on screen.

**What the reporter sees straight after:** a short "What happens next" card: "Water pump failed. Hospital loses water in about 3 hours. Fix this first." This is the payoff that makes reporting feel worthwhile.

**Report data (kept tiny):** service ID, status, backup yes/no, timestamp, device ID. A few bytes, which suits store-and-forward sync.

### 4d. Designing it so the demo works for judges
- **Demo mode:** a hidden button (long-press the title) that loads the Manchester scenario with every service green and resets everything in one tap, so every judge sees the same start.
- **Two or three visible devices:** the tablet, a phone and a laptop dashboard side by side on the table. Judges can watch an update jump from one to the other.
- **Prove it is offline:** show airplane mode or Wi-Fi and data switched off on the tablet, and the app status bar saying "Offline, 2 devices nearby". The dashboard should also say it is not using the internet.
- **Make sync visible:** a short animation, a brief highlight on the changed tile and a small "Received from Tablet 1" toast on the second device. A soft sound is optional.
- **Big and readable:** large text and high contrast so it reads on a table and in a recorded video. Tablet in landscape.
- **One-tap scenario script:** a "Play scenario" button that files the substation-fails reports automatically, as a backup if the live mesh misbehaves, clearly labelled as a replay and never passed off as live.
- **Judges can try it:** hand the tablet over and ask them to tap one service. If the report flow is obvious, that is the best proof.
- **Record a backup video** of the full demo before 17:30, in case the venue radio environment is noisy and Bluetooth or Wi-Fi Direct misbehaves.

### 5. How it maps to each challenge
- **Main challenge (CP6):** models interdependencies, shows knock-on risk and common weak points, and treats the cascade like a natural-disaster style event.
- **Going Dark:** the full loop of report, predict and share works with no internet, power grid or signal, with devices passing data directly between each other.
- **Intelligence Evolved:** collection (field reports and heartbeats), processing (merging and cleaning reports), analysis (cascade engine and risk finder), dissemination (mesh sharing plus dashboard). Name these four stages on screen in the demo.
- **Cold War theme:** civil defence and continuity of government, the Cold War question of "what survives when the lights go out". The Cold War era "four-minute warning" can be the name of the countdown panel.

### 6. Suggested tech (matches your skills)
- **Tablet and phone app:** TypeScript and React, wrapped as an Android app with Capacitor, using a native plugin for Nearby Connections. Local storage with SQLite or IndexedDB.
- **Cascade engine:** plain TypeScript running on the device, shared with the dashboard so both use the same code. Do not write it in Python for the tablet: Python is awkward on Android, and an engine that only runs on a laptop means the tablet cannot predict anything offline, which breaks Going Dark. A Python version is acceptable only on the base-station laptop.
- **Dashboard:** a React web app served from a laptop on the same local network, or from a device. Graph drawing with a library such as Cytoscape.js or D3.
- **Sync format:** a simple append-only list of events that devices exchange, so merging is safe.
- **Fallback if Nearby Connections fights you:** use a Wi-Fi hotspot with no internet and a laptop as base station. It is less impressive but still shows the offline story, so decide early.

### 7. What is real and what is illustrative (be honest in the demo)
The example town, its dependencies and its backup times are illustrative, not real infrastructure data. The value is the method and the working offline tool, and the app lets users enter their own services. Say this plainly to judges; it avoids any impression of fake data.

### 8. Build plan (now 11:25, soft deadline 17:00, submission 18:00)
Split the work if there is more than one person: cascade engine, dashboard, tablet reporting and sync, and the pitch.
1. 11:30-12:00: agree the data format, write the 10 to 15 fictional Manchester nodes.
2. 12:00-13:00: cascade engine with time delays, what-if, single points of failure, tested on a laptop. Highest value.
3. 13:00-14:00: rough end-to-end version early (engine plus basic tablet screen plus basic dashboard), then improve it.
4. 14:00-15:30: device-to-device store-and-forward sync, confidence decay. Riskiest step, test as soon as possible.
5. 15:30-16:30: dashboard polish and control-room look, countdown board, restoration planner (first stretch item).
6. 16:30-17:00: feature freeze. Silence as Signal only if everything else works.
7. 17:00-18:00: rehearse, write-up, screenshots or short video, submit. No new features.

### 9. Demo script (about 3 minutes)
1. State the problem in one sentence (dominoes, shared weak points).
2. Show the dashboard with a healthy town.
3. Turn off Wi-Fi and mobile data on the tablet, on camera.
4. Report the substation failing on the tablet. Show countdowns, the single-point-of-failure warning, and use what-if mode to break a second node.
5. Show the second device and the dashboard receiving the update with no internet.
6. Show the restoration planner recommending the repair that brings back the most services, then the before-and-after comparison. If built, switch off one device to show Silence as Signal.
7. Close with the four intelligence stages and the Cold War framing.

### 10. Risks and how to handle them
- Mesh sync is hard: start early, keep the fallback ready.
- Too much scope: the cascade engine plus a working offline demo beats extra features.
- Judges want to understand it fast: keep screens simple, use colours and countdowns, and avoid jargon.
