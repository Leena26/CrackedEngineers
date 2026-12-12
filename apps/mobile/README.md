# Domino field app (Android) — Dev 1

Capacitor 6 + React + TypeScript, with a custom Java plugin for Google **Nearby Connections**
(`android/app/src/main/java/com/crackedengineers/domino/DominoNearbyPlugin.java`).
The cascade engine is the shared `@domino/engine` package. The app never has its own copy.

## Build and run

```bash
npm install                      # from the repo root
cd apps/mobile
npm test                         # 18 tests: sync (mesh + LAN) and UI flows
npm run dev                      # browser version on :5173 (open 2 tabs = 2 "devices" over BroadcastChannel)
npm run android:apk              # builds android/app/build/outputs/apk/debug/app-debug.apk
npm run android:install          # build + adb install + launch (needs adb on PATH)
```

Needs JDK 17 and Android SDK 34. `android/local.properties` should point `sdk.dir` at your SDK (it is gitignored).

## How it works

- **Event log** (`src/lib/store.ts`): append-only and saved on every change (Capacitor Preferences), so killing the app loses nothing.
- **Mesh** (`src/sync/hub.ts`): on connect, each side sends `hello{vector}`. The reply is the events the peer is missing. New events are relayed to every other peer (store-and-forward). The hello is repeated every 15 seconds to fill gaps left by dropped messages. Payloads are chunked under Nearby's 32 KB limit.
- **Nearby plugin**: `P2P_CLUSTER`. Every device advertises and discovers at once and accepts all connections. If Bluetooth is off, the app asks Android to turn it on. Permissions are requested on first start.
- **LAN** (`src/sync/lan.ts`): every 5 seconds it calls `POST {baseStation}/sync`. It is also the fallback if Nearby misbehaves.
- **Demo mode**: long-press **DOMINO** for 1.2 seconds, then tap Reset demo. A `reset` event spreads to every device.

## Base station contract (for Dev 2)

`POST /sync`, body `LanSyncRequest {deviceId, deviceName, vector, events}`.
1. Merge `events` into the server log with `mergeEvents`.
2. Reply with `LanSyncResponse {vector: versionVector(log), events: missingFor(log, req.vector)}`.

Types and helpers are in `packages/engine/src/protocol.ts` and `sync.ts`. The app uses CapacitorHttp, so CORS headers are not required, but they don't hurt. `scripts/mock-base-station.mjs` is a test-only reference implementation (`npm run mock-base`).

## Test log on real hardware (Samsung Galaxy Tab A7, Android 12)

| Test | Result |
|---|---|
| Install and first launch: device name, permissions prompt, Bluetooth-on prompt | ✅ |
| 3-tap report (tile → Failed): tiles, countdowns, "Fix this first", payoff banner + Undo | ✅ |
| Nearby advertising and discovery start | ✅ (needs a 2nd device for M-1 to M-4) |
| LAN sync to base station: upload, and download with "Received from Phone 1" toast + highlight | ✅ |
| E2E-4: reports made while the base station is down arrive when it comes back | ✅ |
| M-5: force-stop and relaunch keeps the log; sync resumes | ✅ |
| Airplane mode: status shows **Offline**, app fully works, Bluetooth stays on | ✅ |
| Demo reset via long-press, sent to the base station | ✅ |
| Map view | ✅ |
| **M-1 to M-4 over real radios** | ⏳ needs a second Android phone with Play services. Install the same APK on it and file a report on one device |
