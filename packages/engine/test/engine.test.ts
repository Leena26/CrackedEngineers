import { describe, expect, it } from "vitest";
import data from "../../scenario/manchester.json";
import {
  MINUTE, computeCascade, confidenceFor, deriveState, inferSilence, mergeEvents, missingFor,
  restorationPlan, singlePointsOfFailure, versionVector, whatIf,
  type DominoEvent, type NodeState, type Scenario,
} from "../src/index";

const S = data as Scenario;
const T = 1_800_000_000_000;
const H = 60 * MINUTE;

let seqs: Record<string, number> = {};
function ev(partial: Partial<DominoEvent> & { kind: DominoEvent["kind"] }, deviceId = "tablet-1"): DominoEvent {
  const seq = (seqs[deviceId] = (seqs[deviceId] ?? 0) + 1);
  return { id: `${deviceId}:${seq}`, deviceId, seq, ts: T, ...partial } as DominoEvent;
}
const report = (nodeId: string, status: "working" | "struggling" | "failed", ts = T, extra: object = {}, dev = "tablet-1") =>
  ev({ kind: "report", nodeId, status, ts, ...extra } as Partial<DominoEvent> & { kind: "report" }, dev);

function predict(events: DominoEvent[], now = T) {
  return computeCascade(S, deriveState(S, events, now), now);
}

describe("Gate 1: cascade", () => {
  it("no reports: everything working, nothing has failAt", () => {
    const p = predict([]);
    for (const n of S.nodes) {
      expect(p[n.id].status).toBe("working");
      expect(p[n.id].failAt).toBeUndefined();
    }
  });

  it("Substation North fails at T: pump T, exchange T+120m, Mast A T+240m", () => {
    const p = predict([report("substation-north", "failed")]);
    expect(p["substation-north"].failAt).toBe(T);
    expect(p["substation-north"].status).toBe("failed");
    expect(p["water-pump"].failAt).toBe(T);
    expect(p["telecom-exchange"].failAt).toBe(T + 120 * MINUTE);
    expect(p["mast-a"].failAt).toBe(T + 240 * MINUTE);
    expect(p["mast-a"].minutesLeft).toBe(240);
    expect(p["mast-a"].status).toBe("struggling");
    expect(p["substation-south"].failAt).toBeUndefined();
  });

  it("chained buffers: water tower T+180m, hospital via water T+180m+720m", () => {
    const p = predict([report("substation-north", "failed")]);
    expect(p["water-tower"].failAt).toBe(T + 180 * MINUTE);
    expect(p["hospital"].failAt).toBe(T + (180 + 720) * MINUTE);
    expect(p["hospital"].cause).toEqual(["substation-north", "water-pump", "water-tower", "hospital"]);
  });

  it("OR group: hospital power group fails at max(North, South)", () => {
    const p = predict([report("substation-north", "failed"), report("substation-south", "failed", T + 30 * MINUTE)]);
    // power group fails at T+30 (South, the later one) + 720 = T+750, earlier than water path T+900
    expect(p["hospital"].failAt).toBe(T + (30 + 720) * MINUTE);
    expect(p["hospital"].cause).toEqual(["substation-south", "hospital"]);
  });

  it("cause chain: care home through the earlier path (North direct, not via the tower)", () => {
    const p = predict([report("substation-north", "failed")]);
    expect(p["care-home"].failAt).toBe(T + 60 * MINUTE);
    expect(p["care-home"].cause).toEqual(["substation-north", "care-home"]);
    expect(p["mast-b"].cause).toEqual(["substation-north", "telecom-exchange", "mast-b"]);
  });

  it("full substation table", () => {
    const p = predict([report("substation-north", "failed")]);
    const mins = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, v.failAt === undefined ? null : (v.failAt - T) / MINUTE]));
    expect(mins).toEqual({
      "substation-north": 0, "substation-south": null, "telecom-exchange": 120, "mast-a": 240,
      "mast-b": 360, "water-pump": 0, "water-tower": 180, hospital: 900, "care-home": 60,
      "fuel-depot": 480, "road-bridge": 0, "traffic-control": 30, "control-room": 480,
    });
  });

  it("cycle safety: A needs B, B needs A", () => {
    const cyc: Scenario = { id: "c", name: "c", nodes: [
      { id: "a", name: "A", sector: "power", critical: true, position: { x: 0, y: 0 }, dependsOn: [{ anyOf: ["b"] }], bufferMinutes: 10 },
      { id: "b", name: "B", sector: "power", critical: true, position: { x: 1, y: 1 }, dependsOn: [{ anyOf: ["a"] }], bufferMinutes: 20 },
    ] };
    const healthy = computeCascade(cyc, deriveState(cyc, [], T), T);
    expect(healthy.a.status).toBe("working");
    expect(healthy.b.status).toBe("working");
    const st = deriveState(cyc, [report("a", "failed")], T);
    const p = computeCascade(cyc, st, T);
    expect(p.a.failAt).toBe(T);
    expect(p.b.failAt).toBe(T + 20 * MINUTE);
    expect(p.b.cause).toEqual(["a", "b"]);
  });

  it("backupRunning: node is already on its buffer from report time", () => {
    const p = predict([report("hospital", "working", T, { backupRunning: true })]);
    expect(p["hospital"].failAt).toBe(T + 720 * MINUTE);
    expect(p["hospital"].cause).toEqual(["hospital"]);
  });

  it("restored after failed brings the node and everything downstream back", () => {
    const events = [report("substation-north", "failed"), ev({ kind: "restored", nodeId: "substation-north", ts: T + 10 * MINUTE })];
    const p = predict(events, T + 11 * MINUTE);
    for (const n of S.nodes) expect(p[n.id].status, n.id).toBe("working");
  });

  it("restored also clears older downstream failed/on-backup reports (the demo script case)", () => {
    // What the simulator's substation script files: knock-on failures and backups reported by field teams.
    const events = [
      report("substation-north", "failed", T),
      report("telecom-exchange", "struggling", T + 1 * MINUTE, { backupRunning: true }),
      report("water-pump", "failed", T + 2 * MINUTE, { note: "no power" }, "phone-1"),
      report("water-tower", "struggling", T + 3 * MINUTE, { backupRunning: true }, "phone-1"),
      report("traffic-control", "struggling", T + 4 * MINUTE, { backupRunning: true }, "tablet-2"),
      report("road-bridge", "failed", T + 5 * MINUTE, {}, "tablet-2"),
      ev({ kind: "restored", nodeId: "substation-north", ts: T + 10 * MINUTE }),
    ];
    const now = T + 11 * MINUTE;
    const p = predict(events, now);
    for (const n of S.nodes) {
      expect(p[n.id].failAt, n.id).toBeUndefined();
      expect(p[n.id].status, n.id).not.toBe("failed");
    }
    // Upstream-unrelated reports survive: Substation South is not downstream of North.
    const p2 = predict([report("substation-south", "failed", T), ...events], now);
    expect(p2["substation-south"].status).toBe("failed");
    // A report filed AFTER the restore still wins.
    const p3 = predict([...events, report("water-pump", "failed", T + 12 * MINUTE, { note: "flood damage" }, "phone-1")], T + 13 * MINUTE);
    expect(p3["water-pump"].status).toBe("failed");
  });

  it("whatIf does not change the real state and marks inferred", () => {
    const state = deriveState(S, [], T);
    const snapshot = JSON.stringify(state);
    const p = whatIf(S, state, ["telecom-exchange"], T);
    expect(JSON.stringify(state)).toBe(snapshot);
    expect(p["telecom-exchange"].inferred).toBe(true);
    expect(p["mast-a"].inferred).toBe(true);
    expect(p["mast-a"].failAt).toBe(T + 240 * MINUTE);
    expect(p["water-pump"].inferred).toBe(false);
    expect(computeCascade(S, state, T)["mast-a"].failAt).toBeUndefined();
  });

  it("SPOF: Substation North is #1 with at least 3 critical dependents", () => {
    const s = singlePointsOfFailure(S);
    expect(s[0].nodeId).toBe("substation-north");
    expect(s[0].dependentCriticalCount).toBeGreaterThanOrEqual(3);
    expect(s[0].dependentCriticalCount).toBe(9);
    expect(s[1]).toMatchObject({ nodeId: "telecom-exchange", dependentCriticalCount: 4 });
  });

  it("performance: computeCascade on 13 nodes under 5 ms", () => {
    const state = deriveState(S, [report("substation-north", "failed")], T);
    const runs = 200;
    const t0 = performance.now();
    for (let i = 0; i < runs; i++) computeCascade(S, state, T);
    expect((performance.now() - t0) / runs).toBeLessThan(5);
  });
});

describe("deriveState", () => {
  it("latest report wins by (ts, id), ties broken by id", () => {
    const a = report("water-pump", "failed", T, {}, "a-dev");
    const b = report("water-pump", "working", T, {}, "b-dev");
    expect(deriveState(S, [b, a], T)["water-pump"].status).toBe("working"); // "b-dev:1" > "a-dev:1"
    const later = report("water-pump", "struggling", T + 1, {}, "a-dev");
    expect(deriveState(S, [later, b, a], T)["water-pump"].status).toBe("struggling");
  });

  it("reset clears everything before it", () => {
    const events = [report("substation-north", "failed"), ev({ kind: "reset", ts: T + 1, scenarioId: S.id } as never)];
    const st = deriveState(S, events, T + 2);
    expect(st["substation-north"].status).toBe("working");
    expect(st["substation-north"].reportedAt).toBeUndefined();
  });

  it("records who and when", () => {
    const st = deriveState(S, [report("substation-north", "failed", T, {}, "phone-1")], T);
    expect(st["substation-north"]).toMatchObject({ status: "failed", reportedAt: T, byDevice: "phone-1", confidence: 1 });
  });
});

describe("confidence decay", () => {
  it("5 min = 1, 35 min ~ 0.6, 90 min = 0.2", () => {
    expect(confidenceFor(5 * MINUTE)).toBe(1);
    expect(confidenceFor(35 * MINUTE)).toBeCloseTo(0.6, 5);
    expect(confidenceFor(90 * MINUTE)).toBe(0.2);
    expect(confidenceFor(60 * MINUTE)).toBeCloseTo(0.2, 5);
  });
  it("is applied by deriveState", () => {
    const st = deriveState(S, [report("road-bridge", "working", T)], T + 45 * MINUTE);
    expect(st["road-bridge"].confidence).toBeCloseTo(0.44, 5);
  });
});

describe("restorationPlan", () => {
  it("ranks Substation North #1 in the substation scenario", () => {
    const events = [report("substation-north", "failed"), report("road-bridge", "failed")];
    const now = T + 5 * MINUTE;
    const plan = restorationPlan(S, deriveState(S, events, now), now);
    expect(plan[0].nodeId).toBe("substation-north");
    expect(plan[0].servicesSaved).toBeGreaterThan(plan[1].servicesSaved);
    // hospital fails at T+900m, outside the default 12 h horizon, so it is not counted
    expect(plan[0].saves).not.toContain("hospital");
    const day = restorationPlan(S, deriveState(S, events, now), now, 24 * H);
    expect(day[0].saves).toContain("hospital");
  });

  it("repairing the supply stops downstream backups draining", () => {
    const events = [
      report("substation-north", "failed"),
      report("telecom-exchange", "struggling", T + 2 * MINUTE, { backupRunning: true }),
    ];
    const now = T + 5 * MINUTE;
    const plan = restorationPlan(S, deriveState(S, events, now), now);
    expect(plan[0].saves).toEqual(expect.arrayContaining(["telecom-exchange", "mast-a", "mast-b", "control-room"]));
    expect(plan[0].servicesSaved).toBe(10); // all 11 dependents except the hospital (fails after 12 h)
  });

  it("what 'Fix this first' promises matches what a real restored event delivers", () => {
    const events = [
      report("substation-north", "failed", T),
      report("water-pump", "failed", T + 2 * MINUTE, {}, "phone-1"),
      report("water-tower", "struggling", T + 3 * MINUTE, { backupRunning: true }, "phone-1"),
      report("road-bridge", "failed", T + 5 * MINUTE, {}, "tablet-2"),
    ];
    const now = T + 6 * MINUTE;
    const before = predict(events, now);
    const plan = restorationPlan(S, deriveState(S, events, now), now);
    expect(plan[0].nodeId).toBe("substation-north");
    const after = predict([...events, ev({ kind: "restored", nodeId: "substation-north", ts: now })], now);
    const doomed = (p: typeof before, id: string) => p[id].failAt !== undefined && p[id].failAt! <= now + 12 * H;
    const actuallySaved = S.nodes.map((n) => n.id).filter((id) => id !== "substation-north" && doomed(before, id) && !doomed(after, id));
    expect(plan[0].saves.sort()).toEqual(actuallySaved.sort());
  });
});

describe("inferSilence", () => {
  it("flags devices quiet for longer than the threshold", () => {
    const hb = (dev: string, ts: number) => ev({ kind: "heartbeat", ts, deviceName: dev, area: [`${dev}-area`] } as never, dev);
    const events = [hb("tablet-2", T), hb("phone-1", T + 170_000)];
    const out = inferSilence(S, events, T + 4 * MINUTE);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ deviceId: "tablet-2", area: ["tablet-2-area"], silentForMs: 4 * MINUTE });
    expect(inferSilence(S, events, T + 4 * MINUTE, { thresholdMs: 30_000 })).toHaveLength(2);
  });
});

// ---------------------------------------------------------------- merge / sync

function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32);
}
function randomEvents(r: () => number, n: number): DominoEvent[] {
  const out: DominoEvent[] = [];
  for (let i = 0; i < n; i++) {
    const dev = `d${Math.floor(r() * 3)}`;
    const seq = 1 + Math.floor(r() * 6);
    out.push({ kind: "report", id: `${dev}:${seq}`, deviceId: dev, seq, ts: T + Math.floor(r() * 5) * 1000,
      nodeId: S.nodes[seq % S.nodes.length].id, status: "failed" });
  }
  return out;
}

describe("Gate 1: merge properties", () => {
  const r = rng(42);
  const eq = (x: DominoEvent[], y: DominoEvent[]) => expect(JSON.stringify(x)).toBe(JSON.stringify(y));
  it("commutative, associative, idempotent, dedupes (200 random cases)", () => {
    for (let i = 0; i < 200; i++) {
      const a = randomEvents(r, 8), b = randomEvents(r, 8), c = randomEvents(r, 8);
      eq(mergeEvents(a, b), mergeEvents(b, a));
      eq(mergeEvents(a, mergeEvents(b, c)), mergeEvents(mergeEvents(a, b), c));
      const aa = mergeEvents(a, a);
      eq(aa, mergeEvents(aa, aa));
      const ids = aa.map((e) => e.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
  it("does not modify its inputs", () => {
    const a = randomEvents(r, 5), b = randomEvents(r, 5);
    const sa = JSON.stringify(a), sb = JSON.stringify(b);
    mergeEvents(a, b);
    expect(JSON.stringify(a)).toBe(sa);
    expect(JSON.stringify(b)).toBe(sb);
  });
});

describe("Gate 1: versionVector / missingFor", () => {
  const mk = (dev: string, seq: number): DominoEvent =>
    ({ kind: "heartbeat", id: `${dev}:${seq}`, deviceId: dev, seq, ts: T + seq, deviceName: dev });
  it("missingFor returns exactly what the peer lacks", () => {
    const mine = [mk("a", 1), mk("a", 2), mk("a", 3), mk("b", 1), mk("c", 1)];
    const theirs = [mk("a", 1), mk("b", 1)];
    const v = versionVector(theirs);
    expect(v).toEqual({ a: 1, b: 1 });
    expect(missingFor(mine, v).map((e) => e.id).sort()).toEqual(["a:2", "a:3", "c:1"]);
    expect(missingFor(mine, versionVector(mine))).toEqual([]);
  });
  it("a gap is re-sent instead of being skipped forever", () => {
    const peer = [mk("a", 1), mk("a", 3)]; // a:2 was lost in transit
    expect(versionVector(peer)).toEqual({ a: 1 });
    expect(missingFor([mk("a", 1), mk("a", 2), mk("a", 3)], versionVector(peer)).map((e) => e.id)).toContain("a:2");
  });
});

describe("sync soak test", () => {
  it("1,000 rounds of random connects, drops and reports: all logs end identical", () => {
    const r = rng(7);
    const devs = ["t1", "t2", "p1"];
    const logs: Record<string, DominoEvent[]> = { t1: [], t2: [], p1: [] };
    const seq: Record<string, number> = { t1: 0, t2: 0, p1: 0 };
    const sync = (x: string, y: string) => {
      const toY = missingFor(logs[x], versionVector(logs[y]));
      const toX = missingFor(logs[y], versionVector(logs[x]));
      logs[y] = mergeEvents(logs[y], toY);
      logs[x] = mergeEvents(logs[x], toX);
    };
    for (let round = 0; round < 1000; round++) {
      const d = devs[Math.floor(r() * 3)];
      const roll = r();
      if (roll < 0.4) {
        const e: DominoEvent = { kind: "report", id: `${d}:${++seq[d]}`, deviceId: d, seq: seq[d], ts: T + round * 1000,
          nodeId: S.nodes[Math.floor(r() * S.nodes.length)].id, status: r() < 0.5 ? "failed" : "working" };
        logs[d] = mergeEvents(logs[d], [e]);
        // live push to a random peer, which is lost 30% of the time
        const peer = devs[Math.floor(r() * 3)];
        if (peer !== d && r() > 0.3) logs[peer] = mergeEvents(logs[peer], [e]);
      } else if (roll < 0.8) {
        const other = devs[Math.floor(r() * 3)];
        if (other !== d) sync(d, other);
      } // else: nobody in range this round
    }
    // Everyone meets once more (B in the middle relays between A and C).
    sync("t1", "t2"); sync("t2", "p1"); sync("t1", "t2");
    expect(JSON.stringify(logs.t1)).toBe(JSON.stringify(logs.t2));
    expect(JSON.stringify(logs.t2)).toBe(JSON.stringify(logs.p1));
    expect(logs.t1.length).toBe(seq.t1 + seq.t2 + seq.p1);
    // and they derive the same picture
    const now = T + 1000 * 1000;
    expect(JSON.stringify(deriveState(S, logs.t1, now))).toBe(JSON.stringify(deriveState(S, logs.p1, now)));
  });
});

// keep NodeState import used for type-checking helpers
export type _N = NodeState;
