// MOCK DATA for building UIs before packages/engine is ready.
// Every shape here matches the frozen contract (plan.md 2.2/2.3), so swapping to the
// real engine is: replace `buildMock(now)` with deriveState/computeCascade/etc.
// Numbers were worked out by hand from the cascade rule in plan.md 2.3. They are NOT an engine.

import { manchester } from "./scenario";
import type {
  DeviceId, DominoEvent, NodeId, NodeState, Prediction, RestorationEntry, Scenario,
  SilenceEntry, SpofEntry,
} from "./types";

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

export const devices: { deviceId: DeviceId; deviceName: string; area: NodeId[] }[] = [
  { deviceId: "tablet-1", deviceName: "Tablet 1, Substation team", area: ["substation-north", "substation-south"] },
  { deviceId: "phone-1", deviceName: "Phone 1, Water team", area: ["water-pump", "water-tower"] },
  { deviceId: "tablet-2", deviceName: "Tablet 2, Transport team", area: ["road-bridge", "traffic-control", "fuel-depot"] },
];

/** Single points of failure: same for every script (depends only on the scenario). */
export const mockSpof: SpofEntry[] = [
  { nodeId: "substation-north", dependentCriticalCount: 9, dependents: ["telecom-exchange", "mast-a", "mast-b", "water-pump", "water-tower", "hospital", "care-home", "road-bridge", "traffic-control", "control-room", "fuel-depot"] },
  { nodeId: "telecom-exchange", dependentCriticalCount: 4, dependents: ["mast-a", "mast-b", "traffic-control", "control-room"] },
  { nodeId: "water-pump", dependentCriticalCount: 3, dependents: ["water-tower", "hospital", "care-home"] },
  { nodeId: "water-tower", dependentCriticalCount: 2, dependents: ["hospital", "care-home"] },
  { nodeId: "substation-south", dependentCriticalCount: 1, dependents: ["mast-b", "fuel-depot"] },
  { nodeId: "road-bridge", dependentCriticalCount: 0, dependents: ["fuel-depot"] },
];

/** Substation North fails at T: minutes after T each node fails, plus WHY. */
const SUBSTATION_CASCADE: Record<NodeId, { after: number; cause: NodeId[] } | null> = {
  "substation-north": { after: 0, cause: ["substation-north"] },
  "substation-south": null,
  "telecom-exchange": { after: 120, cause: ["substation-north", "telecom-exchange"] },
  "mast-a": { after: 240, cause: ["substation-north", "mast-a"] },
  "mast-b": { after: 360, cause: ["substation-north", "telecom-exchange", "mast-b"] },
  "water-pump": { after: 0, cause: ["substation-north", "water-pump"] },
  "water-tower": { after: 180, cause: ["substation-north", "water-pump", "water-tower"] },
  "hospital": { after: 900, cause: ["substation-north", "water-pump", "water-tower", "hospital"] },
  "care-home": { after: 60, cause: ["substation-north", "care-home"] },
  "fuel-depot": { after: 480, cause: ["substation-north", "road-bridge", "fuel-depot"] },
  "road-bridge": { after: 0, cause: ["substation-north", "road-bridge"] },
  "traffic-control": { after: 30, cause: ["substation-north", "traffic-control"] },
  "control-room": { after: 480, cause: ["substation-north", "telecom-exchange", "control-room"] },
};

function allWorking(scenario: Scenario): Record<NodeId, Prediction> {
  return Object.fromEntries(
    scenario.nodes.map((n) => [n.id, { status: "working", cause: [], inferred: false } as Prediction]),
  );
}

/** Same decay rule as plan.md 2.3: 1 under 10 min, linear to 0.2 at 60 min. */
export function mockConfidence(ageMs: number): number {
  const m = ageMs / MIN;
  if (m <= 10) return 1;
  if (m >= 60) return 0.2;
  return 1 - ((m - 10) / 50) * 0.8;
}

function heartbeats(now: number, seqStart: number): DominoEvent[] {
  return devices.map((d, i) => ({
    kind: "heartbeat", id: `${d.deviceId}:${seqStart + i}`, deviceId: d.deviceId, seq: seqStart + i,
    ts: now - (5 + i * 20) * 1000, deviceName: d.deviceName, area: d.area,
  }));
}

/**
 * Build a full snapshot for "now". Countdowns are relative to now, so call it every
 * second (or once, and tick minutesLeft yourself from failAt).
 * @param startedAt epoch ms when Substation North failed (keep it fixed between calls).
 */
export function buildMock(script: MockScript, now: number, startedAt = now - 5 * MIN): MockSnapshot {
  const scenario = manchester;
  const state: Record<NodeId, NodeState> = Object.fromEntries(
    scenario.nodes.map((n) => [n.id, { status: "working", confidence: 1 } as NodeState]),
  );

  if (script === "healthy") {
    return {
      scenario, events: heartbeats(now, 1), state, predictions: allWorking(scenario),
      spof: mockSpof, restoration: [], silence: [], predictionsAfterFix: allWorking(scenario),
    };
  }

  const T = startedAt;
  const events: DominoEvent[] = [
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

  // Latest report per node -> state (simple; the engine does this for real).
  for (const e of events) {
    if (e.kind !== "report") continue;
    state[e.nodeId] = { status: e.status, reportedAt: e.ts, byDevice: e.deviceId, confidence: mockConfidence(now - e.ts) };
  }

  const predictions: Record<NodeId, Prediction> = {};
  for (const n of scenario.nodes) {
    const c = SUBSTATION_CASCADE[n.id];
    if (!c) { predictions[n.id] = { status: "working", cause: [], inferred: false }; continue; }
    const failAt = T + c.after * MIN;
    const minutesLeft = Math.max(0, Math.ceil((failAt - now) / MIN));
    predictions[n.id] = {
      status: failAt <= now ? "failed" : "struggling",
      failAt, minutesLeft, cause: c.cause, inferred: false,
    };
  }

  const restoration: RestorationEntry[] = [
    { nodeId: "substation-north", servicesSaved: 11,
      saves: ["telecom-exchange", "mast-a", "mast-b", "water-pump", "water-tower", "hospital", "care-home", "road-bridge", "traffic-control", "control-room", "fuel-depot"] },
    { nodeId: "water-pump", servicesSaved: 0, saves: [] },
    { nodeId: "road-bridge", servicesSaved: 0, saves: [] },
  ];

  // Example of Silence as Signal output (stretch). Empty by default; UIs can test with it.
  const silence: SilenceEntry[] = [];

  return {
    scenario, events, state, predictions, spof: mockSpof, restoration, silence,
    predictionsAfterFix: allWorking(scenario),
  };
}

/** Example silence entry, for building the "?" tile before the engine has inferSilence. */
export const exampleSilence: SilenceEntry = {
  area: ["road-bridge", "traffic-control", "fuel-depot"], deviceId: "tablet-2", silentForMs: 4 * MIN,
};
