#!/usr/bin/env node
// Domino simulator: pretends to be N field devices talking to the base station (plan.md 2.4).
//
//   npm run sim -- --devices 3 --script substation           live demo backup
//   npm run sim -- --script substation --replay              labelled REPLAY
//   npm run sim -- --script healthy                          reset to an all-green town
//   npm run sim -- --script restore                          Substation North restored
//   npm run sim -- --script substation --backdate 45         reports 45 min old (decay test)
//   npm run sim -- --script details                          reports with photo, GPS, source grading
//   npm run sim -- --script substation --once                devices go silent after (Silence as Signal)
//
// Options: --url http://host:8080 (default localhost:8080)  --speed 2 (2x faster)
//          --heartbeat 5 (seconds)  --once (exit after the script)  --dry-run (print, send nothing)
import { DEVICES, devicesFor, checkScript, labelReplay, scenario } from "./scripts.js";

const args = parseArgs(process.argv.slice(2));
const URL_ = (args.url ?? process.env.BASE ?? "http://localhost:8080").replace(/\/$/, "");
const N = Number(args.devices ?? 3);
const SCRIPT = args.script ?? "substation";
const SPEED = Number(args.speed ?? 1);
const HEARTBEAT_S = Number(args.heartbeat ?? 5);
const BACKDATE_MS = Number(args.backdate ?? 0) * 60_000;
const REPLAY = !!args.replay;
const DRY = !!args["dry-run"];
const ONCE = !!args.once || DRY;

const steps = checkScript(SCRIPT);
const devices = devicesFor(N).map((d) => ({
  ...d,
  deviceName: REPLAY ? `${d.deviceName} (REPLAY)` : d.deviceName,
  seq: 0,
  outbox: [], // store-and-forward: unsent events stay here until /sync succeeds
}));
const known = {}; // vector: highest seq we have seen per device (for the hello)

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else { out[key] = next; i++; }
  }
  return out;
}

const log = (...m) => console.log(new Date().toLocaleTimeString("en-GB"), ...m);

function makeEvent(dev, partial, ts) {
  dev.seq += 1;
  const base = { id: `${dev.deviceId}:${dev.seq}`, deviceId: dev.deviceId, seq: dev.seq, ts };
  if (partial.kind === "reset") return { ...base, kind: "reset", scenarioId: scenario.id };
  // `seen`: what this device has (delivery receipts): everything the base station told us about, plus its own events
  if (partial.kind === "heartbeat") return { ...base, kind: "heartbeat", deviceName: dev.deviceName, area: dev.area, seen: { ...known, [dev.deviceId]: dev.seq } };
  // "$prev": a follow-up that adds details to this device's previous report (tablet's detailsFor).
  const p = partial.detailsFor === "$prev" ? { ...partial, detailsFor: dev.lastReportId } : partial;
  const e = { ...base, ...labelReplay(p, REPLAY) };
  if (e.kind === "report" && !e.detailsFor) dev.lastReportId = e.id;
  return e;
}

async function sync(dev) {
  if (DRY) { for (const e of dev.outbox) log("DRY", JSON.stringify(e)); dev.outbox = []; return true; }
  const sending = dev.outbox.slice();
  try {
    const res = await fetch(`${URL_}/sync`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: "hello", deviceId: dev.deviceId, deviceName: dev.deviceName, vector: { ...known }, events: sending }),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reply = await res.json();
    for (const e of reply.events ?? []) known[e.deviceId] = Math.max(known[e.deviceId] ?? 0, e.seq);
    for (const e of sending) known[e.deviceId] = Math.max(known[e.deviceId] ?? 0, e.seq);
    dev.outbox = dev.outbox.filter((e) => !sending.includes(e));
    return true;
  } catch (err) {
    log(`! ${dev.deviceId}: base station unreachable (${err.cause?.code ?? err.message}); ${dev.outbox.length} event(s) queued`);
    return false;
  }
}

/** Continue each device's seq from what the base station already holds, so ids never clash. */
async function catchUp() {
  if (DRY) return;
  const probe = { deviceId: "sim-probe", deviceName: "probe", outbox: [] };
  if (!(await sync(probe))) {
    log(`Cannot reach ${URL_}. Start it with: npm run dev:base   (or pass --url http://<ip>:8080)`);
    process.exit(1);
  }
  for (const d of devices) d.seq = known[d.deviceId] ?? 0;
}

function emit(dev, partial, ts = Date.now()) {
  const e = makeEvent(dev, partial, ts);
  dev.outbox.push(e);
  if (e.kind !== "heartbeat") {
    const what = e.kind === "report" ? `${e.nodeId} ${e.status.toUpperCase()}${e.backupRunning ? " (on backup)" : ""}${e.note ? ` · ${e.note}` : ""}`
      : e.kind === "restored" ? `${e.nodeId} RESTORED` : "RESET";
    log(`${dev.deviceId.padEnd(9)} ${what}`);
  }
  return sync(dev);
}

const heartbeatAll = (ts) => Promise.all(devices.map((d) => emit(d, { kind: "heartbeat" }, ts ?? Date.now())));

async function main() {
  log(`Domino simulator · ${devices.length} device(s) · script "${SCRIPT}"${REPLAY ? " · REPLAY" : ""}${BACKDATE_MS ? ` · backdated ${args.backdate} min` : ""} · ${DRY ? "dry run" : URL_}`);
  await catchUp();

  const start = Date.now();
  await heartbeatAll();
  const hb = ONCE ? null : setInterval(() => heartbeatAll(), HEARTBEAT_S * 1000);

  const t0 = Date.now() - BACKDATE_MS;
  for (const s of steps) {
    const due = start + (s.at * 1000) / SPEED;
    const wait = due - Date.now();
    if (wait > 0 && !DRY) await new Promise((r) => setTimeout(r, wait));
    const dev = devices[s.device % devices.length];
    // Keep script order in ts even when backdated: offset from a fixed backdated start.
    const ts = t0 + (Date.now() - start);
    await emit(dev, s.event, ts);
    // A reset drops earlier heartbeats from the active log: say hello again (stamped after it) so names/areas stay known.
    if (s.event.kind === "reset") await heartbeatAll(ts + 1);
  }

  // Flush anything still queued (base station was down for a moment).
  for (let i = 0; i < 10 && devices.some((d) => d.outbox.length); i++) {
    await new Promise((r) => setTimeout(r, 1000));
    await Promise.all(devices.filter((d) => d.outbox.length).map(sync));
  }

  if (ONCE) { log("Script done."); return; }
  log(`Script done. Heartbeats every ${HEARTBEAT_S}s. Ctrl+C to stop (devices then go silent).`);
  process.on("SIGINT", () => { clearInterval(hb); log("Stopped."); process.exit(0); });
}

main();
