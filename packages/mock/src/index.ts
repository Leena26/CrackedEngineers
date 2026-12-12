// MOCK DATA: canned field events for building and demoing UIs with no base station or tablet.
// The events are fake; everything derived from them (state, countdowns, weak spots, restoration)
// comes from the REAL shared engine, so mock mode can never disagree with live mode.

import {
  computeCascade, confidenceForAge, deriveState, inferSilence, restorationPlan, singlePointsOfFailure,
  stateAfterRepair,
  type DeviceId, type DominoEvent, type NodeId, type NodeState, type Prediction, type RestorationEntry,
  type Scenario, type SilenceEntry, type SpofEntry,
} from "@domino/engine";
import { manchester } from "./scenario";

export * from "./types";
export { manchester };

const MIN = 60_000;

export type MockScript = "healthy" | "substation";

export interface MockSnapshot {
  scenario: Scenario;
  events: DominoEvent[];
  state: Record<NodeId, NodeState>;
  predictions: Record<NodeId, Prediction>;
  spof: SpofEntry[];
  restoration: RestorationEntry[];
  silence: SilenceEntry[];
  /** For the before/after view: predictions if the top restoration were done. */
  predictionsAfterFix: Record<NodeId, Prediction>;
}

/** The demo's field teams. Same ids/areas as tools/simulator so mock and live agree. */
export const devices: { deviceId: DeviceId; deviceName: string; area: NodeId[] }[] = [
  { deviceId: "tablet-1", deviceName: "Tablet 1, Substation team", area: ["substation-north", "substation-south"] },
  { deviceId: "phone-1", deviceName: "Phone 1, Water team", area: ["water-pump", "water-tower"] },
  { deviceId: "tablet-2", deviceName: "Tablet 2, Transport team", area: ["road-bridge", "traffic-control", "fuel-depot"] },
];

/** Single points of failure (depends only on the scenario). */
export const mockSpof: SpofEntry[] = singlePointsOfFailure(manchester);

/** Kept for older imports; same decay rule as the engine. */
export const mockConfidence = confidenceForAge;

function heartbeats(now: number, seqStart: number): DominoEvent[] {
  return devices.map((d, i) => ({
    kind: "heartbeat", id: `${d.deviceId}:${seqStart + i}`, deviceId: d.deviceId, seq: seqStart + i,
    ts: now - (5 + i * 20) * 1000, deviceName: d.deviceName, area: d.area,
  }));
}

/** Canned events: Substation North floods at T and teams report what they see. */
export function mockEvents(script: MockScript, now: number, startedAt = now - 5 * MIN): DominoEvent[] {
  if (script === "healthy") return heartbeats(now, 1);
  const T = startedAt;
  return [
    { kind: "report", id: "tablet-2:1", deviceId: "tablet-2", seq: 1, ts: now - 45 * MIN,
      nodeId: "road-bridge", status: "working", note: "checked before storm" },
    { kind: "report", id: "tablet-1:1", deviceId: "tablet-1", seq: 1, ts: T,
      nodeId: "substation-north", status: "failed", note: "flooded" },
    { kind: "report", id: "phone-1:1", deviceId: "phone-1", seq: 1, ts: T + 1 * MIN,
      nodeId: "hospital", status: "working", note: "on mains, generator ready" },
    { kind: "report", id: "tablet-1:2", deviceId: "tablet-1", seq: 2, ts: T + 2 * MIN,
      nodeId: "telecom-exchange", status: "struggling", backupRunning: true },
    ...heartbeats(now, 10),
  ];
}

/**
 * Full snapshot for "now", computed by the real engine from the canned events.
 * @param startedAt epoch ms when Substation North failed (keep it fixed between calls).
 */
export function buildMock(script: MockScript, now: number, startedAt = now - 5 * MIN): MockSnapshot {
  const scenario = manchester;
  const events = mockEvents(script, now, startedAt);
  const state = deriveState(scenario, events, now);
  const predictions = computeCascade(scenario, state, now);
  const restoration = restorationPlan(scenario, state, now);
  const top = restoration[0];
  return {
    scenario, events, state, predictions, spof: mockSpof, restoration,
    silence: inferSilence(scenario, events, now),
    predictionsAfterFix: top ? computeCascade(scenario, stateAfterRepair(scenario, state, top.nodeId, now), now) : predictions,
  };
}

/** Example silence entry, for building the "?" tile. */
export const exampleSilence: SilenceEntry = {
  area: ["road-bridge", "traffic-control", "fuel-depot"], deviceId: "tablet-2", deviceName: "Tablet 2, Transport team",
  silentForMs: 4 * MIN, lastSeen: Date.now() - 4 * MIN,
};
