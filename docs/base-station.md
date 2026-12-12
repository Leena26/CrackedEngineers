# Starting the control room (one page)

The laptop runs the **base station**. Tablets send their reports to it over Wi-Fi, and it serves the **dashboard**. No internet is needed or used.

## 1. Network (2 minutes)
1. On a phone, turn **mobile data OFF**, then turn the **hotspot ON**. With mobile data off, nothing on the hotspot can reach the internet.
2. Join that hotspot from the laptop **and** from every tablet.

## 2. Start it (1 minute)
In the repo folder on the laptop:

```
npm run build -w @domino/dashboard     # only needed once, or after dashboard changes
npm run dev:base
```

It prints a box like this:

```
==============================================================
  DOMINO BASE STATION  ·  port 8080  ·  0 events loaded
==============================================================
  TABLET CONTROL ROOM ADDRESS:  http://192.168.43.12:8080      (Wi-Fi)
  Dashboard on this laptop:     http://localhost:8080
==============================================================
```

If Windows asks whether to allow Node.js on networks, choose **Allow** (private networks).

## 3. Point the tablets at it
On each tablet: **long-press DOMINO** in the title bar → Settings → Control room address → type the **TABLET CONTROL ROOM ADDRESS** from the box (for example `http://192.168.43.12:8080`). The header then shows that the tablet is linked to the control room.

## 4. Open the dashboard
On the laptop, open **http://localhost:8080** in a browser and go full screen (F11).
- Top right should read **Base station linked** and **No internet in use · LAN only**.
- Each tablet appears as a field device once it sends its first message.

## 5. Check it works (30 seconds)
File a report on a tablet. The dashboard map changes colour within about 3 seconds.

## Backup: no tablet
If the tablet fails, a second terminal on the laptop can stand in for it:

| Command | What it does |
|---|---|
| `npm run sim -- --script healthy --once` | Reset to an all-green town |
| `npm run sim -- --devices 3 --script substation` | Live demo: Substation North floods |
| `npm run sim -- --script substation --replay` | Same, clearly labelled **REPLAY** on the dashboard |
| `npm run sim -- --script details` | Reports with photos, GPS and source grading |
| `npm run sim -- --script restore --once` | Substation North is fixed |
| `npm run sim -- --script substation --once` | Devices go silent afterwards: after 3 min the dashboard shows **?** (Silence as Signal). For a faster demo, open the dashboard with `?silence=30` and say so. |

## If something goes wrong
- **Tablet can't connect:** check it's on the same hotspot. Type the address with `http://` and `:8080`. Make sure Windows Firewall allowed Node.js.
- **Dashboard says "Base station lost":** the `npm run dev:base` window was closed. Start it again; nothing is lost, because the log is saved in `apps/base-station/events.json`.
- **Start from a clean slate:** use the tablet's demo reset (long-press DOMINO), or run `npm run sim -- --script healthy --once`.
