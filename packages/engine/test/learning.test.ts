import { describe, expect, it } from "vitest";
import scenarioJson from "../../scenario/manchester.json";
import { applyLearning, computeCascade, deriveState, learnBuffers, type DominoEvent, type Scenario } from "../src";

const sc = scenarioJson as Scenario;
const MIN = 60_000;
const T = 1_700_000_000_000;

let counter = 0;
function report(nodeId: string, status: "working" | "struggling" | "failed", ts: number, deviceId = "d1"): DominoEvent {
  counter++;
  return { kind: "report", id: `${deviceId}:${counter}`, deviceId, seq: counter, ts, nodeId, status };
}
function restored(nodeId: string, ts: number, deviceId = "d1"): DominoEvent {
  counter++;
  return { kind: "restored", id: `${deviceId}:${counter}`, deviceId, seq: counter, ts, nodeId };
}
function reset(ts: number, deviceId = "d1"): DominoEvent {
  counter++;
  return { kind: "reset", id: `${deviceId}:${counter}`, deviceId, seq: counter, ts, scenarioId: sc.id };
}
const later = T + 10 * 60 * MIN;

describe("learnBuffers (self-correcting predictions)", () => {
  it("no failure reports: nothing learned", () => {
    expect(learnBuffers(sc, [], later)).toEqual({});
    expect(learnBuffers(sc, [report("care-home", "struggling", T)], later)).toEqual({});
  });

  it("care home stops 42 min after the substation: one observation, learned below 60", () => {
    const care = report("care-home", "failed", T + 42 * MIN);
    const l = learnBuffers(sc, [report("substation-north", "failed", T), care], later);
    expect(Object.keys(l)).toEqual(["care-home"]);
    expect(l["care-home"]).toEqual({ prior: 60, learned: 51, observations: [{ minutes: 42, reportId: care.id }], confidence: 0.5 });
  });

  it("two outages: observations average with the prior", () => {
    const ev = [
      report("substation-north", "failed", T),
      report("care-home", "failed", T + 42 * MIN),
      restored("substation-north", T + 100 * MIN),
      report("substation-north", "failed", T + 200 * MIN),
      report("care-home", "failed", T + 230 * MIN),
    ];
    const l = learnBuffers(sc, ev, later)["care-home"];
    expect(l.observations.map((o) => o.minutes)).toEqual([42, 30]);
    expect(l.learned).toBe(Math.round((60 + 42 + 30) / 3));
    expect(l.confidence).toBeCloseTo(2 / 3);
  });

  it("a repeat failed report for the same outage is not a second observation", () => {
    const ev = [report("substation-north", "failed", T), report("care-home", "failed", T + 42 * MIN), report("care-home", "failed", T + 90 * MIN, "d2")];
    expect(learnBuffers(sc, ev, later)["care-home"].observations).toHaveLength(1);
  });

  it("rejects outliers (more than 3x the plan)", () => {
    const ev = [report("substation-north", "failed", T), report("care-home", "failed", T + 200 * MIN)];
    expect(learnBuffers(sc, ev, later)).toEqual({});
  });

  it("failure with no upstream loss is not an observation", () => {
    expect(learnBuffers(sc, [report("care-home", "failed", T)], later)).toEqual({});
  });

  it("services with no backup learn nothing", () => {
    const ev = [report("substation-north", "failed", T), report("water-pump", "failed", T + 5 * MIN)];
    expect(learnBuffers(sc, ev, later)).toEqual({});
  });

  it("a reset clears what was learned", () => {
    const ev = [report("substation-north", "failed", T), report("care-home", "failed", T + 42 * MIN), reset(T + 60 * MIN)];
    expect(learnBuffers(sc, ev, later)).toEqual({});
  });

  it("learns from the prior plan only (no feedback) and is the same in any event order", () => {
    const ev = [
      report("substation-north", "failed", T),
      report("telecom-exchange", "failed", T + 60 * MIN),
      report("care-home", "failed", T + 42 * MIN),
    ];
    const a = learnBuffers(sc, ev, later);
    const b = learnBuffers(sc, [...ev].reverse(), later);
    expect(a).toEqual(b);
    expect(a["telecom-exchange"].learned).toBe(90);
    expect(a["care-home"].learned).toBe(51);
  });

  it("applyLearning never mutates and changes the cascade for the node and its dependents", () => {
    const snapshot = JSON.stringify(sc);
    const ev = [report("substation-north", "failed", T), report("telecom-exchange", "failed", T + 60 * MIN)];
    const learned = learnBuffers(sc, ev, later);
    const sc2 = applyLearning(sc, learned);
    expect(JSON.stringify(sc)).toBe(snapshot);
    expect(sc2.nodes.find((n) => n.id === "telecom-exchange")!.bufferMinutes).toBe(90);

    // a fresh outage: the learned plan predicts the exchange (and the control room after it) sooner
    const state = deriveState(sc, [report("substation-north", "failed", T)], T);
    const before = computeCascade(sc, state, T);
    const after = computeCascade(sc2, state, T);
    expect(before["telecom-exchange"].failAt).toBe(T + 120 * MIN);
    expect(after["telecom-exchange"].failAt).toBe(T + 90 * MIN);
    expect(after["control-room"].failAt).toBe(before["control-room"].failAt! - 30 * MIN);
  });

  it("ignores reports from the future", () => {
    const ev = [report("substation-north", "failed", T), report("care-home", "failed", T + 42 * MIN)];
    expect(learnBuffers(sc, ev, T + 10 * MIN)).toEqual({});
  });
});
