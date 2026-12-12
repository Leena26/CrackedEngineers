// Integration: the REAL base station (server.js, spawned) driven by the tablet app's REAL sync code
// (apps/mobile EventStore + SyncHub + LanSync). Covers the network logic of Gate 2 E2E-4 and Gate 3 M-6
// without hardware. Radios are faked; HTTP and WebSocket are real.
import { afterEach, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { computeCascade, deriveState, type DominoEvent } from "@domino/engine";
import { manchester } from "@domino/scenario";
import { memoryKV } from "../../mobile/src/lib/kv";
import { EventStore } from "../../mobile/src/lib/store";
import { SyncHub, type MeshTransport } from "../../mobile/src/sync/hub";
import { LanSync } from "../../mobile/src/sync/lan";
import { receiptParts } from "../../mobile/src/ui/intel";

const SERVER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../server.js");
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- real server
let port = 18_000 + Math.floor(Math.random() * 2000);
const procs: ChildProcess[] = [];

async function startServer(eventsFile: string): Promise<ChildProcess> {
  const p = spawn(process.execPath, [SERVER], { env: { ...process.env, PORT: String(port), EVENTS_FILE: eventsFile }, stdio: "pipe" });
  procs.push(p);
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(`http://localhost:${port}/health`)).ok) return p; } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error("base station did not start");
}
async function stopServer(p: ChildProcess) {
  const exited = new Promise((r) => p.once("exit", r));
  p.kill();
  await exited;
}
afterEach(async () => {
  for (const p of procs.splice(0)) if (p.exitCode === null && p.signalCode === null) await stopServer(p);
  port++;
});
const tmpLog = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "domino-")), "events.json");

/** A dashboard: subscribes to /live and keeps the latest full log. */
function dashboard() {
  const ws = new WebSocket(`ws://localhost:${port}/live`);
  const d = { events: [] as DominoEvent[], close: () => ws.close() };
  ws.on("message", (m) => { const msg = JSON.parse(String(m)); if (msg.type === "log") d.events = msg.events; });
  return d;
}
async function waitFor(cond: () => boolean, ms = 3000) {
  for (let t = 0; t < ms && !cond(); t += 50) await sleep(50);
  expect(cond()).toBe(true);
}

// ---------------------------------------------------------------- fake radio (same idea as apps/mobile tests)
class Radio {
  nodes = new Map<string, Transport>();
  links = new Set<string>();
  key = (a: string, b: string) => [a, b].sort().join("~");
  link(a: string, b: string) {
    const ta = this.nodes.get(a)!, tb = this.nodes.get(b)!;
    this.links.add(this.key(a, b));
    ta.up?.(b, tb.name);
    tb.up?.(a, ta.name);
  }
}
class Transport implements MeshTransport {
  name = "";
  up?: (id: string, name: string) => void;
  down?: (id: string) => void;
  msg?: (id: string, data: string) => void;
  constructor(public id: string, private radio: Radio) { radio.nodes.set(id, this); }
  async start(name: string) { this.name = name; }
  async stop() {}
  async send(peer: string, data: string) {
    if (!this.radio.links.has(this.radio.key(this.id, peer))) throw new Error("not linked");
    const t = this.radio.nodes.get(peer)!;
    queueMicrotask(() => t.msg?.(this.id, data));
  }
  onPeerUp(cb: (id: string, name: string) => void) { this.up = cb; }
  onPeerDown(cb: (id: string) => void) { this.down = cb; }
  onMessage(cb: (id: string, data: string) => void) { this.msg = cb; }
}

async function device(id: string, name: string, radio?: Radio) {
  const store = new EventStore(memoryKV(), { deviceId: id, deviceName: name });
  await store.load();
  let hub: SyncHub | undefined;
  if (radio) { hub = new SyncHub(store, new Transport(id, radio), { helloIntervalMs: 0 }); await hub.start(); }
  const sent: number[] = []; // how many events each /sync POST carried
  const lan = new LanSync(store, `http://localhost:${port}`, {
    fetchImpl: (async (url: string, init: RequestInit) => {
      sent.push(JSON.parse(String(init.body)).events.length);
      return fetch(url, init);
    }) as typeof fetch,
  });
  return { store, hub, lan, sent };
}
const report = (store: EventStore, nodeId: string, status: "failed" | "struggling" | "working" = "failed") =>
  store.append({ kind: "report", nodeId, status });

describe("tablet app <-> base station <-> dashboard (real HTTP + WebSocket)", () => {
  it("E2E-4: reports filed while the base station is down all arrive when it comes back", async () => {
    const log = tmpLog();
    const tab = await device("tab1", "Tablet 1");
    expect(await tab.lan.tick()).toBe(false); // nothing listening yet

    report(tab.store, "substation-north");
    report(tab.store, "water-pump");
    report(tab.store, "telecom-exchange", "struggling");
    expect(await tab.lan.tick()).toBe(false); // still down: kept on the tablet

    await startServer(log);
    const dash = dashboard();
    expect(await tab.lan.tick()).toBe(true);
    await waitFor(() => dash.events.filter((e) => e.kind === "report").length === 3);
    dash.close();

    // Saved to disk too, and survives a base-station restart.
    const p2 = procs[procs.length - 1];
    await stopServer(p2);
    await startServer(log);
    const dash2 = dashboard();
    await waitFor(() => dash2.events.length === 3);
    dash2.close();
  });

  it("vector: after the first sync the tablet stops re-sending what the base station has", async () => {
    await startServer(tmpLog());
    const tab = await device("tab1", "Tablet 1");
    report(tab.store, "substation-north");
    report(tab.store, "water-pump");
    await tab.lan.tick();
    await tab.lan.tick();
    report(tab.store, "road-bridge");
    await tab.lan.tick();
    expect(tab.sent).toEqual([2, 0, 1]);
  });

  it("delivery receipt: after one sync with the real base station, the tablet's receipt says Control room", async () => {
    await startServer(tmpLog());
    const tab = await device("tab1", "Tablet 1");
    const ev = report(tab.store, "substation-north");
    const ctx = () => ({ events: tab.store.events, direct: tab.lan.directVectors(), me: "tab1", now: Date.now(), nameOf: (id: string) => tab.store.nameOf(id), controlRoom: true });
    expect(receiptParts(ev, ctx())).toEqual([{ id: "control-room", name: "Control room", got: false }]);
    expect(await tab.lan.tick()).toBe(true);
    expect(receiptParts(ev, ctx())).toEqual([{ id: "control-room", name: "Control room", got: true }]);
  });

  it("M-6: a report filed on an OFFLINE tablet reaches the dashboard through a phone on the hotspot", async () => {
    await startServer(tmpLog());
    const dash = dashboard();
    const radio = new Radio();
    const tablet = await device("tab1", "Tablet 1", radio); // mesh only, never talks to the base station
    const phone = await device("ph1", "Phone 1", radio);    // mesh + LAN

    report(tablet.store, "substation-north");
    radio.link("tab1", "ph1");
    await waitFor(() => phone.store.events.some((e) => e.deviceId === "tab1"));

    expect(await phone.lan.tick()).toBe(true);
    await waitFor(() => dash.events.some((e) => e.kind === "report" && e.deviceId === "tab1" && e.nodeId === "substation-north"));
    dash.close();
  });

  it("other devices' reports flow back down to the tablet, and both compute the same countdowns (E2E-2)", async () => {
    await startServer(tmpLog());
    const a = await device("tab1", "Tablet 1");
    const b = await device("ph1", "Phone 1");
    report(a.store, "substation-north");
    await a.lan.tick();
    await b.lan.tick(); // b learns a's report from the base station
    report(b.store, "water-pump");
    await b.lan.tick();
    await a.lan.tick(); // a learns b's report

    expect(a.store.events.map((e) => e.id).sort()).toEqual(b.store.events.map((e) => e.id).sort());
    const dash = dashboard();
    await waitFor(() => dash.events.length === 2);
    const now = Date.now();
    const onTablet = computeCascade(manchester, deriveState(manchester, a.store.events, now), now);
    const onDashboard = computeCascade(manchester, deriveState(manchester, dash.events, now), now);
    expect(onDashboard["mast-a"].minutesLeft).toBe(onTablet["mast-a"].minutesLeft);
    expect(onDashboard).toEqual(onTablet);
    dash.close();
  });
});
