import { computeCascade } from "./cascade";
import { activeEvents, deriveState } from "./state";
import type { DominoEvent, NodeId, Scenario } from "./types";

const MIN = 60_000;
/** Observations longer than this many times the planned backup are treated as mistakes. */
export const LEARN_OUTLIER_FACTOR = 3;

export interface Observation {
  /** How long the backup actually lasted, whole minutes. */
  minutes: number;
  /** The "failed" report that ended it. */
  reportId: string;
}

export interface Learned {
  /** Backup minutes from the scenario (the plan). */
  prior: number;
  /** Corrected estimate: mean of the prior (weight 1) and every observation (weight 1 each), whole minutes. */
  learned: number;
  observations: Observation[];
  /** 0..1, n / (n + 1). */
  confidence: number;
}

/**
 * Self-correcting predictions: learn how long each service's backup REALLY lasts from what
 * happened in the field. Derived only from the shared event log, so every device learns the
 * same thing with nothing extra sent. Pure and deterministic (events are sorted first).
 *
 * An observation: a service with a backup (bufferMinutes > 0) is reported "failed" at F, while
 * it was not already failed, and it had lost its supply at L < F. L comes from the PRIOR scenario
 * and only the events before that report (the report itself excluded): the earliest time any
 * required group had all members failed (a restore of the service itself refills its backup, so
 * L is then no earlier than the restore). Learned values never feed back into L.
 *
 * Only services with at least one accepted observation appear in the result.
 */
export function learnBuffers(scenario: Scenario, events: readonly DominoEvent[], now: number): Record<NodeId, Learned> {
  const byId = new Map(scenario.nodes.map((n) => [n.id, n]));
  const active = activeEvents(events).filter((e) => e.ts <= now);
  const obs = new Map<NodeId, Observation[]>();

  active.forEach((e, i) => {
    if (e.kind !== "report" || e.status !== "failed") return;
    const node = byId.get(e.nodeId);
    if (!node || node.bufferMinutes <= 0) return;
    const before = active.slice(0, i);
    const state = deriveState(scenario, before, e.ts);
    if (state[node.id]?.status === "failed") return; // same outage reported again
    const preds = computeCascade(scenario, state, e.ts);

    let lossAt = Infinity;
    for (const g of node.dependsOn) {
      let groupFail = -Infinity;
      let valid = false;
      for (const m of g.anyOf) {
        if (!byId.has(m)) continue;
        valid = true;
        groupFail = Math.max(groupFail, preds[m]?.failAt ?? Infinity);
      }
      if (valid) lossAt = Math.min(lossAt, groupFail);
    }
    if (lossAt === Infinity) return; // no upstream loss: nothing to learn from
    const own = state[node.id];
    if (own?.restored && own.reportedAt !== undefined) lossAt = Math.max(lossAt, own.reportedAt);
    if (!(lossAt < e.ts)) return;

    const minutes = Math.round((e.ts - lossAt) / MIN);
    if (minutes <= 0 || minutes > LEARN_OUTLIER_FACTOR * node.bufferMinutes) return; // outlier
    const list = obs.get(node.id) ?? [];
    list.push({ minutes, reportId: e.id });
    obs.set(node.id, list);
  });

  const out: Record<NodeId, Learned> = {};
  for (const n of scenario.nodes) {
    const list = obs.get(n.id);
    if (!list?.length) continue;
    const sum = list.reduce((a, o) => a + o.minutes, n.bufferMinutes);
    out[n.id] = {
      prior: n.bufferMinutes,
      learned: Math.round(sum / (list.length + 1)),
      observations: list,
      confidence: list.length / (list.length + 1),
    };
  }
  return out;
}

/** A copy of the scenario with learned backup times. Never mutates the input. */
export function applyLearning(scenario: Scenario, learned: Record<NodeId, Learned>): Scenario {
  return {
    ...scenario,
    nodes: scenario.nodes.map((n) => (learned[n.id] ? { ...n, bufferMinutes: learned[n.id].learned } : n)),
  };
}
