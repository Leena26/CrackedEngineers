import { describe, expect, it, vi } from "vitest";
import { deriveState, receivedBy, versionVector, type DominoEvent } from "@domino/engine";
import { manchester } from "@domino/scenario";
import { memoryKV, type KV } from "../src/lib/kv";
import { EventStore, KEYS } from "../src/lib/store";
import { SyncHub, type MeshTransport } from "../src/sync/hub";
import { LanSync } from "../src/sync/lan";

/** In-memory radio. link()/unlink() simulate devices coming into and out of range. */
class FakeRadio {
  nodes = new Map<string, FakeTransport>();
  links = new Set<string>();
  dropRate = 0;
  key(a: string, b: string) {
    return [a, b].sort().join("~");
  }
  link(a: string, b: string) {
    const ta = this.nodes.get(a)!, tb = this.nodes.get(b)!;
    if (!ta.started || !tb.started || this.links.has(this.key(a, b))) return;
    this.links.add(this.key(a, b));
    ta.up?.(b, tb.name);
    tb.up?.(a, ta.name);
  }
  unlink(a: string, b: string) {
    if (!this.links.delete(this.key(a, b))) return;
    this.nodes.get(a)?.down?.(b);
    this.nodes.get(b)?.down?.(a);
  }
}
class FakeTransport implements MeshTransport {
  started = false;
  name = "";
  up?: (id: string, name: string) => void;
  down?: (id: string) => void;
  msg?: (id: string, data: string) => void;
  constructor(public id: string, private radio: FakeRadio) {
    radio.nodes.set(id, this);
  }
  async start(name: string) {
    this.started = true;
    this.name = name;
  }
  async stop() {
    this.started = false;
    for (const l of [...this.radio.links]) {
      const [a, b] = l.split("~");
      if (a === this.id || b === this.id) this.radio.unlink(a, b);
    }
  }
  async send(peerId: string, data: string) {
    if (!this.radio.links.has(this.radio.key(this.id, peerId))) throw new Error("not linked");
    if (Math.random() < this.radio.dropRate) return;
    const target = this.radio.nodes.get(peerId)!;
    queueMicrotask(() => target.msg?.(this.id, data));
  }
  onPeerUp(cb: (id: string, name: string) => void) {
    this.up = cb;
  }
  onPeerDown(cb: (id: string) => void) {
    this.down = cb;
  }
  onMessage(cb: (id: string, data: string) => void) {
    this.msg = cb;
  }
}

let clock = 1_700_000_000_000;
const now = () => clock;
const flush = () => new Promise((r) => setTimeout(r, 0));
async function settle() {
  for (let i = 0; i < 10; i++) await flush();
}

async function device(radio: FakeRadio, id: string, name: string, kv: KV = memoryKV()) {
  const store = new EventStore(kv, { deviceId: id, deviceName: name }, now);
  await store.load();
  const t = new FakeTransport(id, radio);
  const hub = new SyncHub(store, t, { helloIntervalMs: 0, now });
  await hub.start();
  return { store, hub, t, kv };
}

const fail = (store: EventStore, nodeId: string) => store.append({ kind: "report", nodeId, status: "failed" });
const statusOf = (store: EventStore, nodeId: string) => deriveState(manchester, store.events, clock)[nodeId].status;

describe("mesh sync (Gate 3, simulated radios)", () => {
  it("M-1: a report reaches a connected peer and the toast source is the sender", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "tab1", "Tablet 1");
    const b = await device(radio, "ph1", "Phone 1");
    radio.link("tab1", "ph1");
    const seen = vi.fn();
    b.store.subscribe((c) => c.kind === "remote" && seen(c.source, c.events.length));
    fail(a.store, "substation-north");
    await settle();
    expect(statusOf(b.store, "substation-north")).toBe("failed");
    expect(seen).toHaveBeenCalledWith("Tablet 1", 1);
  });

  it("M-2: store-and-forward when the peer comes back", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "tab1", "Tablet 1");
    const b = await device(radio, "ph1", "Phone 1");
    fail(a.store, "substation-north");
    fail(a.store, "water-pump");
    expect(b.store.events.length).toBe(0);
    radio.link("tab1", "ph1");
    await settle();
    expect(b.store.events.map((e) => e.id)).toEqual(a.store.events.map((e) => e.id));
  });

  it("M-3: relay A -> B -> C when A and C never meet", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    const c = await device(radio, "C", "Tablet C");
    radio.link("A", "B");
    fail(a.store, "substation-north");
    await settle();
    radio.unlink("A", "B");
    radio.link("B", "C");
    await settle();
    expect(statusOf(c.store, "substation-north")).toBe("failed");
    // live relay while all connected
    radio.link("A", "B");
    await settle();
    fail(a.store, "hospital");
    await settle();
    expect(statusOf(c.store, "hospital")).toBe("failed");
  });

  it("M-4: conflicting offline reports converge to the later one on both sides", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    a.store.append({ kind: "report", nodeId: "hospital", status: "failed" });
    clock += 1000;
    b.store.append({ kind: "report", nodeId: "hospital", status: "struggling" });
    radio.link("A", "B");
    await settle();
    expect(statusOf(a.store, "hospital")).toBe("struggling");
    expect(statusOf(b.store, "hospital")).toBe("struggling");
    expect(a.store.events).toEqual(b.store.events);
  });

  it("M-5: kill and reopen keeps the log and resyncs", async () => {
    const radio = new FakeRadio();
    const kvA = memoryKV();
    const a = await device(radio, "A", "Tablet A", kvA);
    fail(a.store, "substation-north");
    await a.store.flush();
    await a.hub.stop();
    // "reopen": a fresh store on the same storage
    const radio2 = new FakeRadio();
    const a2 = await device(radio2, "A", "Tablet A", kvA);
    expect(statusOf(a2.store, "substation-north")).toBe("failed");
    // new events continue the sequence (no id collision)
    const e = fail(a2.store, "hospital");
    expect(e.seq).toBe(2);
    const b = await device(radio2, "B", "Phone B");
    radio2.link("A", "B");
    await settle();
    expect(b.store.events.length).toBe(2);
    expect(JSON.parse(kvA.data[KEYS.events]).length).toBe(2);
  });

  it("heals dropped messages via periodic hello", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    radio.link("A", "B");
    await settle();
    radio.dropRate = 1; // everything lost
    fail(a.store, "substation-north");
    fail(a.store, "water-pump");
    await settle();
    expect(b.store.events.length).toBe(0);
    radio.dropRate = 0;
    b.hub.helloAll();
    await settle();
    expect(b.store.events.length).toBe(2);
  });

  it("reset spreads and clears every device", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    radio.link("A", "B");
    fail(a.store, "substation-north");
    await settle();
    clock += 10;
    b.store.append({ kind: "reset", scenarioId: manchester.id });
    await settle();
    expect(statusOf(a.store, "substation-north")).toBe("working");
  });

  it("large logs are chunked and still arrive whole", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    for (let i = 0; i < 600; i++) {
      clock += 1;
      a.store.append({ kind: "heartbeat", deviceName: "Tablet A".repeat(5) });
    }
    radio.link("A", "B");
    await settle();
    expect(b.store.events.length).toBe(600);
  });
});

describe("LAN sync to base station", () => {
  /** Minimal in-process server with the base-station contract. */
  function fakeServer() {
    let log: DominoEvent[] = [];
    let up = true;
    const f = (async (_url: string, init: RequestInit) => {
      if (!up) throw new Error("network down");
      const { mergeEvents, missingFor, versionVector } = await import("@domino/engine");
      const req = JSON.parse(String(init.body));
      log = mergeEvents(log, req.events);
      const body = { vector: versionVector(log), events: missingFor(log, req.vector) };
      return { ok: true, status: 200, json: async () => body } as Response;
    }) as unknown as typeof fetch;
    return { f, get log() { return log; }, setUp(v: boolean) { up = v; }, push(e: DominoEvent) { log = [...log, e]; } };
  }

  it("E2E-4: reports made while the base station is down arrive later", async () => {
    const srv = fakeServer();
    const store = new EventStore(memoryKV(), { deviceId: "tab1", deviceName: "Tablet 1" }, now);
    const lan = new LanSync(store, "http://base:8787", { fetchImpl: srv.f, now });
    srv.setUp(false);
    fail(store, "substation-north");
    fail(store, "water-pump");
    fail(store, "hospital");
    expect(await lan.tick()).toBe(false);
    expect(lan.lastError).toBeTruthy();
    srv.setUp(true);
    expect(await lan.tick()).toBe(true);
    expect(srv.log.length).toBe(3);
    // second tick sends nothing new
    fail(store, "care-home");
    await lan.tick();
    expect(srv.log.length).toBe(4);
  });

  it("pulls events other devices gave the base station", async () => {
    const srv = fakeServer();
    srv.push({ kind: "report", id: "ph:1", deviceId: "ph", seq: 1, ts: clock, nodeId: "mast-a", status: "failed" });
    const store = new EventStore(memoryKV(), { deviceId: "tab1", deviceName: "Tablet 1" }, now);
    const lan = new LanSync(store, "http://base:8787", { fetchImpl: srv.f, now });
    await lan.tick();
    expect(statusOf(store, "mast-a")).toBe("failed");
  });
});

describe("delivery receipts", () => {
  it("A files, B merges and sends a hello straight back: A knows B has it (no 15 s wait)", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "tab1", "Tablet 1");
    const b = await device(radio, "ph1", "Phone 1");
    radio.link("tab1", "ph1");
    await settle();
    const ev = fail(a.store, "substation-north");
    expect(receivedBy(ev, a.store.events, a.hub.directVectors())).toEqual([]);
    await settle();
    expect(b.store.events.some((e) => e.id === ev.id)).toBe(true);
    expect(receivedBy(ev, a.store.events, a.hub.directVectors())).toEqual(["ph1"]);
  });

  it("relay A -> B -> C (A and C never meet): C's heartbeat `seen` reaches A through B", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "A", "Tablet A");
    const b = await device(radio, "B", "Phone B");
    const c = await device(radio, "C", "Tablet C");
    radio.link("A", "B");
    radio.link("B", "C");
    await settle();
    const ev = fail(a.store, "substation-north");
    await settle();
    expect(c.store.events.some((e) => e.id === ev.id)).toBe(true);
    expect(receivedBy(ev, a.store.events, a.hub.directVectors())).not.toContain("C");
    // what Runtime.beat() sends: a heartbeat carrying this device's vector
    c.store.append({ kind: "heartbeat", deviceName: "Tablet C", seen: versionVector(c.store.events) });
    await settle();
    expect(receivedBy(ev, a.store.events, a.hub.directVectors())).toContain("C");
  });

  it("the ack is debounced: 10 quick event messages produce at most 2 acks", async () => {
    const radio = new FakeRadio();
    const a = await device(radio, "tab1", "Tablet 1");
    const b = await device(radio, "ph1", "Phone 1");
    radio.link("tab1", "ph1");
    await settle();
    let hellos = 0;
    const send = b.t.send.bind(b.t);
    b.t.send = async (peer, data) => { if (JSON.parse(data).type === "hello") hellos++; return send(peer, data); };
    for (let i = 0; i < 10; i++) a.store.append({ kind: "report", nodeId: "hospital", status: i % 2 ? "failed" : "working" });
    await settle();
    await new Promise((r) => setTimeout(r, 650));
    await settle();
    expect(hellos).toBeGreaterThanOrEqual(1);
    expect(hellos).toBeLessThanOrEqual(2);
  });

  it("LAN: after a successful sync, the control room appears in the direct vectors", async () => {
    const store = new EventStore(memoryKV(), { deviceId: "tab1", deviceName: "Tablet 1" }, now);
    let log: DominoEvent[] = [];
    const f = (async (_u: string, init: RequestInit) => {
      const { mergeEvents, missingFor } = await import("@domino/engine");
      const req = JSON.parse(String(init.body));
      log = mergeEvents(log, req.events);
      return { ok: true, status: 200, json: async () => ({ vector: versionVector(log), events: missingFor(log, req.vector) }) } as Response;
    }) as unknown as typeof fetch;
    const lan = new LanSync(store, "http://base:8080", { fetchImpl: f, now });
    const ev = fail(store, "substation-north");
    expect(lan.directVectors()).toEqual({});
    expect(await lan.tick()).toBe(true);
    expect(receivedBy(ev, store.events, lan.directVectors())).toEqual(["control-room"]);
  });
});
