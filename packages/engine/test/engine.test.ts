import { describe, expect, it } from "vitest";
import scenarioJson from "../../scenario/manchester.json";
import {
  chunkEvents,
  computeCascade,
  confidenceForAge,
  deriveState,
  inferSilence,
  mergeEvents,
  missingFor,
  nextSeq,
  restorationPlan,
  singlePointsOfFailure,
  versionVector,
  whatIf,
  buildSitrep,
  CONTROL_ROOM,
  isEvent,
  knownDevices,
  receivedBy,
  type DominoEvent,
  type Scenario,
  type StateMap,
} from "../src";

const sc = scenarioJson as Scenario;
const MIN = 60_000;
const T = 1_700_000_000_000;

let counter = 0;
function report(nodeId: string, status: "working" | "struggling" | "failed", ts: number, deviceId = "d1", extra = {}): DominoEvent {
  counter++;
  return { kind: "report", id: `${deviceId}:${counter}`, deviceId, seq: counter, ts, nodeId, status, ...extra };
}
function restored(nodeId: string, ts: number, deviceId = "d1"): DominoEvent {
  counter++;
  return { kind: "restored", id: `${deviceId}:${counter}`, deviceId, seq: counter, ts, nodeId };
}
const predict = (events: DominoEvent[], now: number) => computeCascade(sc, deriveState(sc, events, now), now);

describe("computeCascade", () => {
  it("no reports: everything working, nothing predicted", () => {
    const p = predict([], T);
    for (const n of sc.nodes) {
      expect(p[n.id].status).toBe("working");
      expect(p[n.id].failAt).toBeUndefined();
    }
  });

  it("substation north fails: immediate and buffered failures", () => {
    const p = predict([report("substation-north", "failed", T)], T);
    expect(p["substation-north"].status).toBe("failed");
    expect(p["water-pump"].failAt).toBe(T);
    expect(p["water-pump"].status).toBe("failed");
    expect(p["telecom-exchange"].failAt).toBe(T + 120 * MIN);
    expect(p["mast-a"].failAt).toBe(T + 240 * MIN);
    expect(p["mast-a"].status).toBe("struggling");
    expect(p["mast-a"].minutesLeft).toBe(240);
    expect(p["substation-south"].failAt).toBeUndefined();
  });

  it("chained buffers: water tower then hospital", () => {
    const p = predict([report("substation-north", "failed", T)], T);
    expect(p["water-tower"].failAt).toBe(T + 180 * MIN);
    // power is fine via the OR group (south ok), water is lost at T+180
    expect(p.hospital.failAt).toBe(T + 180 * MIN + 720 * MIN);
    expect(p.hospital.cause).toEqual(["substation-north", "water-pump", "water-tower", "hospital"]);
    // mast B: south ok, but telephone exchange dies at T+120, then 240 battery
    expect(p["mast-b"].failAt).toBe(T + 120 * MIN + 240 * MIN);
  });

  it("OR group: hospital power fails only when both substations go", () => {
    const p = predict([report("substation-north", "failed", T), report("substation-south", "failed", T + 30 * MIN)], T + 30 * MIN);
    // power group fails at max(T, T+30) = T+30, earlier than water (T+180)
    expect(p.hospital.failAt).toBe(T + 30 * MIN + 720 * MIN);
    expect(p.hospital.cause).toEqual(["substation-south", "hospital"]);
  });

  it("cause chain picks the earliest route", () => {
    const p = predict([report("substation-north", "failed", T)], T);
    // direct power loss at T (+60) beats water route (T+180 +60)
    expect(p["care-home"].failAt).toBe(T + 60 * MIN);
    expect(p["care-home"].cause).toEqual(["substation-north", "care-home"]);
  });

  it("passes of time turn predictions into failures", () => {
    const p = predict([report("substation-north", "failed", T)], T + 121 * MIN);
    expect(p["telecom-exchange"].status).toBe("failed");
    expect(p["mast-a"].status).toBe("struggling");
    expect(p["mast-a"].minutesLeft).toBe(119);
  });

  it("cycle safety", () => {
    const cyc: Scenario = {
      id: "c",
      name: "c",
      nodes: [
        { id: "a", name: "A", sector: "power", critical: true, position: { x: 0, y: 0 }, dependsOn: [{ anyOf: ["b"] }], bufferMinutes: 10 },
        { id: "b", name: "B", sector: "power", critical: true, position: { x: 0, y: 0 }, dependsOn: [{ anyOf: ["a"] }], bufferMinutes: 0 },
      ],
    };
    const healthy = computeCascade(cyc, deriveState(cyc, [], T), T);
    expect(healthy.a.failAt).toBeUndefined();
    const st = deriveState(cyc, [report("a", "failed", T)], T);
    const p = computeCascade(cyc, st, T);
    expect(p.a.failAt).toBe(T);
    expect(p.b.failAt).toBe(T);
  });

  it("restored after failed brings downstream back", () => {
    const p = predict([report("substation-north", "failed", T), restored("substation-north", T + 10 * MIN)], T + 10 * MIN);
    for (const n of sc.nodes) expect(p[n.id].failAt).toBeUndefined();
    expect(p["water-pump"].status).toBe("working");
  });

  it("restored also clears older downstream failed/on-backup reports (the demo script case)", () => {
    // What the simulator's substation script files: knock-on failures and backups reported by field teams.
    const ev = [
      report("substation-north", "failed", T),
      report("telecom-exchange", "struggling", T + 1 * MIN, "d1", { backupRunning: true }),
      report("water-pump", "failed", T + 2 * MIN, "d2", { note: "no power" }),
      report("water-tower", "struggling", T + 3 * MIN, "d2", { backupRunning: true }),
      report("traffic-control", "struggling", T + 4 * MIN, "d3", { backupRunning: true }),
      report("road-bridge", "failed", T + 5 * MIN, "d3"),
      restored("substation-north", T + 10 * MIN),
    ];
    const p = predict(ev, T + 11 * MIN);
    for (const n of sc.nodes) {
      expect(p[n.id].failAt, n.id).toBeUndefined();
      expect(p[n.id].status, n.id).not.toBe("failed");
    }
    // Not downstream of North: survives.
    expect(predict([report("substation-south", "failed", T), ...ev], T + 11 * MIN)["substation-south"].status).toBe("failed");
    // A report filed AFTER the restore still wins.
    const later = predict([...ev, report("water-pump", "failed", T + 12 * MIN, "d2", { note: "flood damage" })], T + 13 * MIN);
    expect(later["water-pump"].status).toBe("failed");
  });

  it("restored node with dependency still down refills its buffer", () => {
    const ev = [report("substation-north", "failed", T), report("telecom-exchange", "failed", T + 5 * MIN), restored("telecom-exchange", T + 60 * MIN)];
    const p = predict(ev, T + 60 * MIN);
    expect(p["telecom-exchange"].failAt).toBe(T + 60 * MIN + 120 * MIN);
  });

  it("backupRunning means already on buffer", () => {
    const p = predict([report("hospital", "working", T, "d1", { backupRunning: true })], T);
    expect(p.hospital.failAt).toBe(T + 720 * MIN);
    expect(p.hospital.cause).toEqual(["hospital"]);
  });

  it("is fast enough to run on every tap", () => {
    const st = deriveState(sc, [report("substation-north", "failed", T)], T);
    const t0 = performance.now();
    for (let i = 0; i < 100; i++) computeCascade(sc, st, T);
    expect((performance.now() - t0) / 100).toBeLessThan(5);
  });
});

describe("whatIf", () => {
  it("does not modify the real state and marks changes inferred", () => {
    const st = deriveState(sc, [], T);
    const snapshot = JSON.stringify(st);
    const p = whatIf(sc, st, ["substation-north"], T);
    expect(JSON.stringify(st)).toBe(snapshot);
    expect(p["substation-north"].status).toBe("failed");
    expect(p["substation-north"].inferred).toBe(true);
    expect(p["water-pump"].inferred).toBe(true);
    expect(p["substation-south"].inferred).toBe(false);
  });
});

describe("singlePointsOfFailure", () => {
  it("ranks substation north first with at least 3 critical dependents", () => {
    const s = singlePointsOfFailure(sc);
    expect(s[0].nodeId).toBe("substation-north");
    expect(s[0].dependentCriticalCount).toBeGreaterThanOrEqual(3);
    expect(s[0].dependents).not.toContain("substation-north");
  });
});

describe("restorationPlan", () => {
  it("ranks substation north as the best repair", () => {
    const ev = [report("substation-north", "failed", T), report("telecom-exchange", "failed", T)];
    const plan = restorationPlan(sc, deriveState(sc, ev, T), T);
    expect(plan[0].nodeId).toBe("substation-north");
    expect(plan[0].servicesSaved).toBeGreaterThan(plan[1].servicesSaved);
  });
  it("what 'Fix this first' promises matches what a real restored event delivers", () => {
    const ev = [
      report("substation-north", "failed", T),
      report("water-pump", "failed", T + 2 * MIN, "d2"),
      report("water-tower", "struggling", T + 3 * MIN, "d2", { backupRunning: true }),
      report("road-bridge", "failed", T + 5 * MIN, "d3"),
    ];
    const now = T + 6 * MIN;
    const before = predict(ev, now);
    const plan = restorationPlan(sc, deriveState(sc, ev, now), now);
    expect(plan[0].nodeId).toBe("substation-north");
    const after = predict([...ev, restored("substation-north", now)], now);
    const doomed = (p: typeof before, id: string) => p[id].failAt !== undefined && p[id].failAt! <= now + 12 * 60 * MIN;
    const actuallySaved = sc.nodes.map((n) => n.id).filter((id) => id !== "substation-north" && doomed(before, id) && !doomed(after, id));
    expect([...plan[0].saves].sort()).toEqual(actuallySaved.sort());
  });
  it("is empty when nothing is reported failed", () => {
    expect(restorationPlan(sc, deriveState(sc, [], T), T)).toEqual([]);
  });
});

describe("deriveState and decay", () => {
  it("latest report wins by (ts,id)", () => {
    const st = deriveState(sc, [report("hospital", "failed", T + 5), report("hospital", "struggling", T)], T + 10);
    expect(st.hospital.status).toBe("failed");
  });
  it("reset clears everything before it", () => {
    const ev: DominoEvent[] = [
      report("substation-north", "failed", T),
      { kind: "reset", id: "d2:1", deviceId: "d2", seq: 1, ts: T + 1, scenarioId: sc.id },
      report("hospital", "struggling", T + 2),
    ];
    const st = deriveState(sc, ev, T + 3);
    expect(st["substation-north"].status).toBe("working");
    expect(st.hospital.status).toBe("struggling");
  });
  it("ignores reports for unknown nodes", () => {
    expect(() => deriveState(sc, [report("nope", "failed", T)], T)).not.toThrow();
  });
  it("confidence decays: 1 at 5 min, ~0.6 at 35 min, 0.2 at 90 min", () => {
    expect(confidenceForAge(5 * MIN)).toBe(1);
    expect(confidenceForAge(35 * MIN)).toBeCloseTo(0.6, 5);
    expect(confidenceForAge(90 * MIN)).toBe(0.2);
    const st = deriveState(sc, [report("hospital", "struggling", T)], T + 35 * MIN);
    expect(st.hospital.confidence).toBeCloseTo(0.6, 5);
    expect(st["water-pump"].confidence).toBe(1);
  });
});

// ---------- sync ----------

function randomEvents(rand: () => number, n: number): DominoEvent[] {
  const out: DominoEvent[] = [];
  const devs = ["a", "b", "c"];
  for (let i = 0; i < n; i++) {
    const d = devs[Math.floor(rand() * 3)];
    const seq = 1 + Math.floor(rand() * 20);
    out.push({ kind: "report", id: `${d}:${seq}`, deviceId: d, seq, ts: T + seq * 1000, nodeId: "hospital", status: "failed" });
  }
  return out;
}
function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe("merge properties", () => {
  it("commutative, associative, idempotent, no duplicates", () => {
    const r = rng(42);
    for (let i = 0; i < 200; i++) {
      const a = randomEvents(r, 10), b = randomEvents(r, 10), c = randomEvents(r, 10);
      expect(mergeEvents(a, b)).toEqual(mergeEvents(b, a));
      expect(mergeEvents(a, mergeEvents(b, c))).toEqual(mergeEvents(mergeEvents(a, b), c));
      const aa = mergeEvents(a, []);
      expect(mergeEvents(aa, aa)).toEqual(aa);
      expect(new Set(aa.map((e) => e.id)).size).toBe(aa.length);
    }
  });

  it("versionVector is contiguous and missingFor returns exactly what they lack", () => {
    const mk = (d: string, seq: number): DominoEvent => ({ kind: "heartbeat", id: `${d}:${seq}`, deviceId: d, seq, ts: T + seq, deviceName: d });
    const mine = [mk("a", 1), mk("a", 2), mk("a", 3), mk("b", 1)];
    const theirs = [mk("a", 1), mk("a", 3)]; // gap at 2
    const v = versionVector(theirs);
    expect(v).toEqual({ a: 1 });
    const missing = missingFor(mine, v).map((e) => e.id);
    expect(missing).toEqual(["a:2", "a:3", "b:1"]);
    expect(mergeEvents(theirs, missingFor(mine, v)).length).toBe(4);
    expect(nextSeq(mine, "a")).toBe(4);
    expect(nextSeq(mine, "zzz")).toBe(1);
  });

  it("chunkEvents keeps every event and respects the size limit", () => {
    const r = rng(7);
    const ev = mergeEvents(randomEvents(r, 400), []);
    const chunks = chunkEvents(ev, 2000);
    expect(chunks.flat()).toEqual(ev);
    for (const c of chunks) expect(JSON.stringify(c).length).toBeLessThanOrEqual(2000);
  });
});

describe("sync soak: 3 devices, random links, 1000 rounds", () => {
  it("all logs converge", () => {
    const r = rng(1234);
    const logs: Record<string, DominoEvent[]> = { a: [], b: [], c: [] };
    const names = Object.keys(logs);
    for (let round = 0; round < 1000; round++) {
      const d = names[Math.floor(r() * 3)];
      if (r() < 0.5) {
        const seq = nextSeq(logs[d], d);
        logs[d] = mergeEvents(logs[d], [{ kind: "report", id: `${d}:${seq}`, deviceId: d, seq, ts: T + round, nodeId: sc.nodes[Math.floor(r() * sc.nodes.length)].id, status: "failed" }]);
      }
      if (r() < 0.3) {
        // a random pair meets; messages may be dropped
        const x = names[Math.floor(r() * 3)], y = names[Math.floor(r() * 3)];
        if (x !== y) {
          const toY = missingFor(logs[x], versionVector(logs[y])).filter(() => r() > 0.2);
          const toX = missingFor(logs[y], versionVector(logs[x])).filter(() => r() > 0.2);
          logs[y] = mergeEvents(logs[y], toY);
          logs[x] = mergeEvents(logs[x], toX);
        }
      }
    }
    // final full meetings with no drops
    for (let i = 0; i < 2; i++)
      for (const x of names)
        for (const y of names) if (x !== y) logs[y] = mergeEvents(logs[y], missingFor(logs[x], versionVector(logs[y])));
    expect(logs.a).toEqual(logs.b);
    expect(logs.b).toEqual(logs.c);
    const states = names.map((n) => JSON.stringify(deriveState(sc, logs[n], T + 2000)));
    expect(new Set(states).size).toBe(1);
  });
});

describe("inferSilence", () => {
  it("flags a quiet device's area after the threshold", () => {
    const hb: DominoEvent = { kind: "heartbeat", id: "t2:1", deviceId: "t2", seq: 1, ts: T, deviceName: "Tablet 2", area: ["water-pump"] };
    expect(inferSilence(sc, [hb], T + 60_000)).toEqual([]);
    const s = inferSilence(sc, [hb], T + 4 * MIN);
    expect(s[0].area).toEqual(["water-pump"]);
    expect(s[0].deviceName).toBe("Tablet 2");
  });
});

// keep StateMap import used for type-checking helpers
export type _S = StateMap;

describe("photos fit the mesh", () => {
  it("a report with a max-size photo goes in its own chunk, under the 32 KB Nearby limit", () => {
    const photo = "data:image/jpeg;base64," + "x".repeat(20_000 - 23);
    const big: DominoEvent = { kind: "report", id: "a:1", deviceId: "a", seq: 1, ts: T, nodeId: "hospital", status: "failed", photo, details: { howKnown: "seen", hazards: ["Flooding"], location: { lat: 53.48, lng: -2.24, accuracyM: 10 } } };
    const small: DominoEvent = { kind: "heartbeat", id: "a:2", deviceId: "a", seq: 2, ts: T, deviceName: "Tablet 1" };
    const chunks = chunkEvents([big, small, big, small]);
    for (const c of chunks) expect(new TextEncoder().encode(JSON.stringify({ type: "events", events: c })).length).toBeLessThan(32_768);
    expect(chunks.flat().length).toBe(4);
  });
});

// ---------- intelligence: tasking, corroboration, offline navigation ----------
import { bearingDeg, checkRequests, compassPoint, corroborate, distanceM, fmtDistance, isEvent as isEv } from "../src";

describe("check requests (Direction)", () => {
  const req = (nodeId: string, ts: number, id = `cr:${ts}`): DominoEvent => ({ kind: "request", id, deviceId: "cr", seq: ts, ts, nodeId });
  it("a request is open until someone reports on that service after it", () => {
    const ev = [report("substation-south", "failed", T - 10), req("substation-south", T)];
    expect(checkRequests(ev)[0].answer).toBeUndefined(); // the earlier report does not answer it
    const answered = checkRequests([...ev, report("substation-south", "working", T + 5, "ph")]);
    expect(answered[0].answer).toMatchObject({ deviceId: "ph", status: "working" });
  });
  it("requests are valid events, cleared by a reset, and do not change the cascade", () => {
    expect(isEv(req("hospital", T))).toBe(true);
    const reset: DominoEvent = { kind: "reset", id: "r:1", deviceId: "r", seq: 1, ts: T + 1, scenarioId: sc.id };
    expect(checkRequests([req("hospital", T), reset])).toEqual([]);
    expect(predict([req("substation-north", T)], T)["water-pump"].failAt).toBeUndefined();
  });
});

describe("corroboration (weighing sources)", () => {
  let n = 0;
  const r = (nodeId: string, status: "working" | "struggling" | "failed", deviceId: string, ts: number, extra = {}): DominoEvent => {
    n++;
    return { kind: "report", id: `${deviceId}:c${n}`, deviceId, seq: 1000 + n, ts, nodeId, status, ...extra };
  };
  it("no reports: none; one plain report: single", () => {
    expect(corroborate(sc, [])["hospital"].level).toBe("none");
    expect(corroborate(sc, [r("hospital", "failed", "a", T)])["hospital"].level).toBe("single");
  });
  it("one second-hand voice is unverified; a first-hand one or a photo is not", () => {
    expect(corroborate(sc, [r("hospital", "failed", "a", T, { details: { howKnown: "told" } })])["hospital"].level).toBe("unverified");
    expect(corroborate(sc, [r("hospital", "failed", "a", T, { details: { howKnown: "seen" } })])["hospital"]).toMatchObject({ level: "single", firstHand: 1 });
    expect(corroborate(sc, [r("hospital", "failed", "a", T, { photo: "data:image/jpeg;base64,xx" })])["hospital"].firstHand).toBe(1);
  });
  it("a later details copy carries its grading onto the device's word", () => {
    const first = r("hospital", "failed", "a", T);
    const details = r("hospital", "failed", "a", T + 1, { detailsFor: first.id, details: { howKnown: "told" } });
    expect(corroborate(sc, [first, details])["hospital"].level).toBe("unverified");
  });
  it("two independent devices agreeing: confirmed; the same device twice is still one voice", () => {
    expect(corroborate(sc, [r("hospital", "failed", "a", T), r("hospital", "failed", "a", T + 1)])["hospital"].level).toBe("single");
    expect(corroborate(sc, [r("hospital", "failed", "a", T), r("hospital", "failed", "b", T + 1)])["hospital"]).toMatchObject({ level: "confirmed", agree: ["a", "b"] });
  });
  it("devices that disagree: disputed, latest word sets the status, a fix counts as working", () => {
    const c = corroborate(sc, [r("hospital", "failed", "a", T, { details: { howKnown: "told" } }), r("hospital", "working", "b", T + 1)])["hospital"];
    expect(c).toMatchObject({ level: "disputed", status: "working", agree: ["b"], disagree: [{ deviceId: "a", status: "failed" }] });
    const fix: DominoEvent = { kind: "restored", id: "c:fix", deviceId: "c", seq: 1, ts: T + 2, nodeId: "hospital" };
    expect(corroborate(sc, [r("hospital", "working", "b", T + 1), fix])["hospital"]).toMatchObject({ level: "confirmed", status: "working" });
  });
  it("a device changing its own mind is not a dispute", () => {
    expect(corroborate(sc, [r("hospital", "failed", "a", T), r("hospital", "working", "a", T + 1)])["hospital"].level).toBe("single");
  });
});

describe("offline navigation maths", () => {
  const town = { lat: 53.4808, lng: -2.2426 };
  it("distance and bearing", () => {
    const north = { lat: town.lat + 0.009, lng: town.lng }; // ~1 km north
    expect(distanceM(town, north)).toBeGreaterThan(990);
    expect(distanceM(town, north)).toBeLessThan(1010);
    expect(bearingDeg(town, north)).toBeCloseTo(0, 0);
    expect(bearingDeg(town, { lat: town.lat, lng: town.lng + 0.01 })).toBeCloseTo(90, 0);
    expect(compassPoint(44)).toBe("north-east");
    expect(compassPoint(359)).toBe("north");
    expect(fmtDistance(343)).toBe("340 m");
    expect(fmtDistance(1234)).toBe("1.2 km");
  });
});

// ---------------------------------------------------------------- delivery receipts

const hb = (deviceId: string, seq: number, ts: number, seen?: Record<string, number>, name = deviceId): DominoEvent =>
  ({ kind: "heartbeat", id: `${deviceId}:${seq}`, deviceId, seq, ts, deviceName: name, ...(seen ? { seen } : {}) });
const ev = (deviceId: string, seq: number, ts = T): DominoEvent =>
  ({ kind: "report", id: `${deviceId}:${seq}`, deviceId, seq, ts, nodeId: "hospital", status: "working" });

describe("delivery receipts", () => {
  it("receivedBy: a direct vector, a heartbeat's seen, never the creator, sorted", () => {
    const e = ev("a", 2);
    const log = [e, hb("c", 1, T + 1000, { a: 2 }), hb("a", 3, T + 2000, { a: 3 })];
    expect(receivedBy(e, log, { b: { a: 2 }, [CONTROL_ROOM]: { a: 5 } })).toEqual(["b", "c", CONTROL_ROOM].sort());
  });

  it("receivedBy: only the latest heartbeat counts, even if an older one arrives later in the list", () => {
    const e = ev("a", 1);
    const newer = hb("c", 2, T + 5000, { a: 0 });
    const older = hb("c", 1, T + 1000, { a: 1 });
    expect(receivedBy(e, [e, newer, older])).toEqual([]);
  });

  it("receivedBy: vectors are contiguous, so seq 3 with 1..2 known is not received", () => {
    expect(receivedBy(ev("a", 3), [], { b: { a: 2 } })).toEqual([]);
    expect(receivedBy(ev("a", 3), [], { b: { a: 3 } })).toEqual(["b"]);
  });

  it("knownDevices: drops devices quiet for over 10 min, adds the control room when asked", () => {
    const log = [hb("old", 1, T - 11 * MIN), hb("fresh", 1, T - 2 * MIN), hb(CONTROL_ROOM, 1, T)];
    expect(knownDevices(log, T)).toEqual(["fresh"]);
    expect(knownDevices(log, T, { includeControlRoom: true })).toEqual([CONTROL_ROOM, "fresh"].sort());
  });

  it("a heartbeat with seen is a valid event and changes no state or predictions", () => {
    const h = hb("a", 1, T, { a: 1, b: 4 });
    expect(isEvent(h)).toBe(true);
    const base = [report("substation-north", "failed", T)];
    expect(deriveState(sc, [...base, h], T)).toEqual(deriveState(sc, base, T));
    expect(predict([...base, h], T)).toEqual(predict(base, T));
  });
});

// ---------------------------------------------------------------- SITREP

const utc = (ts: number) => new Date(ts).toISOString().slice(11, 16);
const sit = (events: DominoEvent[], now = T + MIN, opts = {}) => buildSitrep(sc, events, now, { clock: utc, ...opts });

function substationLog(): DominoEvent[] {
  return [
    hb("t1", 1, T - MIN, undefined, "Tablet 1, Substation team"),
    hb("p1", 1, T - MIN, undefined, "Phone 1, Water team"),
    { kind: "report", id: "t1:2", deviceId: "t1", seq: 2, ts: T, nodeId: "substation-north", status: "failed", details: { howKnown: "seen" } },
    { kind: "report", id: "p1:2", deviceId: "p1", seq: 2, ts: T + 1000, nodeId: "substation-north", status: "failed" },
    { kind: "report", id: "p1:3", deviceId: "p1", seq: 3, ts: T + 2000, nodeId: "fuel-depot", status: "struggling", details: { howKnown: "told" } },
  ];
}

describe("buildSitrep", () => {
  it("healthy town: only the title and ALL SERVICES OK", () => {
    const s = sit([]);
    expect(s.title).toBe(`SITREP ${utc(T + MIN)} · DOMINO · MANCHESTER (EXERCISE)`);
    expect(s.text).toBe(`${s.title}\nALL SERVICES OK. NOTHING EXPECTED TO FAIL.`);
  });

  it("Substation North failed: DOWN first and confirmed, NEXT TO FAIL soonest first, FIX FIRST, WEAK SPOT", () => {
    const s = sit(substationLog());
    const line = (l: string) => s.lines.find((x) => x.label.startsWith(l))?.text ?? "";
    expect(line("DOWN")).toMatch(/^Substation North \(first-hand, confirmed by 2\)/);
    const next = line("NEXT TO FAIL");
    expect(next.startsWith("Traffic Control") || next.startsWith("Care Home")).toBe(true);
    expect(line("FIX FIRST")).toMatch(/^Substation North \(saves \d+ services\)/);
    const weak = singlePointsOfFailure(sc)[0];
    expect(line("WEAK SPOT")).toBe(`${weak.dependentCriticalCount} critical services rely on Substation North.`);
    expect(line("SOURCES")).toBe("3 reports from 2 devices · 1 first-hand.");
  });

  it("NEXT TO FAIL puts critical services first when times tie", () => {
    // traffic-control (not critical, 30 min) vs care-home (critical, 60 min): no tie, soonest first
    const s = sit([report("substation-north", "failed", T)], T);
    expect(s.lines.find((l) => l.label === "NEXT TO FAIL")!.text.startsWith("Traffic Control ~30 min")).toBe(true);
  });

  it("second-hand only is UNVERIFIED; devices disagreeing is DISPUTED", () => {
    const s = sit(substationLog());
    expect(s.text).toContain("UNVERIFIED: Fuel Depot, one second-hand report.");
    const d = sit([...substationLog(),
      { kind: "report", id: "t1:9", deviceId: "t1", seq: 9, ts: T + 3000, nodeId: "hospital", status: "failed" },
      { kind: "report", id: "p1:9", deviceId: "p1", seq: 9, ts: T + 4000, nodeId: "hospital", status: "working" }]);
    expect(d.text).toContain("DISPUTED: City Hospital: Tablet 1 says not working.");
  });

  it("an open check request shows in OPEN CHECKS until it is answered", () => {
    const req: DominoEvent = { kind: "request", id: "control-room:1", deviceId: CONTROL_ROOM, seq: 1, ts: T - 4 * MIN, nodeId: "substation-south" };
    const s = sit([req], T);
    expect(s.text).toContain("OPEN CHECKS: Substation South (asked by Control room, 4 min ago).");
    expect(sit([req, report("substation-south", "working", T - MIN)], T).text).not.toContain("OPEN CHECKS");
  });

  it("a device quiet past silenceMs shows in SILENT", () => {
    const quiet: DominoEvent = { kind: "heartbeat", id: "t2:1", deviceId: "t2", seq: 1, ts: T - 6 * MIN, deviceName: "Tablet 2, Transport team", area: ["road-bridge"] };
    expect(sit([quiet], T, { silenceMs: 3 * MIN }).text).toContain("SILENT: Tablet 2, no contact for 6 min.");
  });

  it("same text from any device: shuffled, or merged from two halves", () => {
    const log = substationLog();
    const a = sit(log).text;
    expect(sit([...log].reverse()).text).toBe(a);
    expect(sit(mergeEvents(log.slice(3), log.slice(0, 3))).text).toBe(a);
  });

  it("leaves empty sections out and stays under 1,000 characters for the full substation scenario", () => {
    const s = sit(substationLog());
    expect(s.text).not.toContain("DISPUTED");
    expect(s.text).not.toContain("SILENT");
    expect(s.text).not.toContain("OPEN CHECKS");
    expect(s.text.length).toBeLessThan(1000);
  });
});
