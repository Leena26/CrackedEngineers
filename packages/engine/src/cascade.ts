import { clearDownstream } from "./state";
import type { NodeId, NodeState, Prediction, PredictionMap, Scenario, StateMap } from "./types";

const MIN = 60_000;

interface Calc {
  failAt: number; // Infinity = not predicted to fail
  via?: NodeId; // dependency that caused the failure
  direct: boolean; // reported failed, or (for what-if) forced failed
}

/**
 * Cascade rule (plan.md 2.3):
 * - reported failed: fails at its report time.
 * - otherwise: fails at the earliest time any required group has ALL members failed, plus bufferMinutes.
 * - reported with backupRunning: already on buffer, so fails no later than reportedAt + buffer.
 * - explicitly restored: buffer is full again, so dependency loss counts from max(groupFail, restoredAt).
 * Repeats until nothing changes, so cycles are safe.
 */
export function computeCascade(scenario: Scenario, state: StateMap, now: number): PredictionMap {
  const nodes = scenario.nodes;
  const calc = new Map<NodeId, Calc>();

  for (const n of nodes) {
    const s = state[n.id];
    if (s?.status === "failed") calc.set(n.id, { failAt: s.reportedAt ?? now, direct: true });
    else calc.set(n.id, { failAt: Infinity, direct: false });
  }

  const maxPasses = nodes.length + 2;
  for (let pass = 0; pass < maxPasses; pass++) {
    let changed = false;
    for (const n of nodes) {
      const c = calc.get(n.id)!;
      if (c.direct) continue;
      const s: NodeState | undefined = state[n.id];

      // Earliest time any required group is fully lost.
      let lossAt = Infinity;
      let lossVia: NodeId | undefined;
      for (const g of n.dependsOn) {
        let groupFail = -Infinity;
        let groupVia: NodeId | undefined;
        let valid = false;
        for (const m of g.anyOf) {
          const mc = calc.get(m);
          if (!mc) continue; // unknown id: ignore
          valid = true;
          if (mc.failAt > groupFail) {
            groupFail = mc.failAt;
            groupVia = m;
          }
        }
        if (!valid) continue;
        if (groupFail < lossAt) {
          lossAt = groupFail;
          lossVia = groupVia;
        }
      }

      const buffer = n.bufferMinutes * MIN;
      let failAt = Infinity;
      let via: NodeId | undefined;
      if (lossAt !== Infinity) {
        const start = s?.restored && s.reportedAt !== undefined ? Math.max(lossAt, s.reportedAt) : lossAt;
        failAt = start + buffer;
        via = lossVia;
      }
      if (s?.backupRunning && s.reportedAt !== undefined && buffer > 0) {
        const onBackup = s.reportedAt + buffer;
        if (onBackup < failAt) {
          failAt = onBackup;
          via = undefined;
        }
      }

      if (failAt < c.failAt) {
        c.failAt = failAt;
        c.via = via;
        changed = true;
      }
    }
    if (!changed) break;
  }

  const causeOf = (id: NodeId): NodeId[] => {
    const chain: NodeId[] = [];
    const seen = new Set<NodeId>();
    let cur: NodeId | undefined = id;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      chain.unshift(cur);
      cur = calc.get(cur)?.via;
    }
    return chain;
  };

  const out: PredictionMap = {};
  for (const n of nodes) {
    const c = calc.get(n.id)!;
    const s = state[n.id];
    const p: Prediction = { status: s?.status ?? "working", cause: [], inferred: false };
    if (c.failAt !== Infinity) {
      p.failAt = c.failAt;
      p.cause = causeOf(n.id);
      if (c.direct || c.failAt <= now) {
        p.status = "failed";
      } else {
        p.status = "struggling";
        p.minutesLeft = Math.ceil((c.failAt - now) / MIN);
      }
    }
    out[n.id] = p;
  }
  return out;
}

function withFailed(state: StateMap, ids: readonly NodeId[], at: number): StateMap {
  const copy: StateMap = {};
  for (const [k, v] of Object.entries(state)) copy[k] = { ...v };
  for (const id of ids) copy[id] = { status: "failed", reportedAt: at, confidence: 1 };
  return copy;
}

/** Predictions as if `breakIds` failed now. Never modifies `state`. Changed nodes are marked inferred. */
export function whatIf(scenario: Scenario, state: StateMap, breakIds: readonly NodeId[], now: number): PredictionMap {
  const base = computeCascade(scenario, state, now);
  const toBreak = breakIds.filter((id) => base[id]?.status !== "failed");
  const res = computeCascade(scenario, withFailed(state, toBreak, now), now);
  for (const [id, p] of Object.entries(res)) {
    const b = base[id];
    if (toBreak.includes(id) || b.failAt !== p.failAt || b.status !== p.status) p.inferred = true;
  }
  return res;
}

export interface SpofEntry {
  nodeId: NodeId;
  dependentCriticalCount: number;
  dependents: NodeId[];
}

/** For each node: which critical nodes would (eventually) fail if it alone failed. Highest first. */
export function singlePointsOfFailure(scenario: Scenario): SpofEntry[] {
  const healthy: StateMap = {};
  for (const n of scenario.nodes) healthy[n.id] = { status: "working", confidence: 1 };
  const critical = new Set(scenario.nodes.filter((n) => n.critical).map((n) => n.id));

  const out = scenario.nodes.map((n) => {
    const res = computeCascade(scenario, withFailed(healthy, [n.id], 0), 0);
    const dependents = Object.keys(res)
      .filter((id) => id !== n.id && critical.has(id) && res[id].failAt !== undefined)
      .sort();
    return { nodeId: n.id, dependentCriticalCount: dependents.length, dependents };
  });
  return out.sort((a, b) => b.dependentCriticalCount - a.dependentCriticalCount || a.nodeId.localeCompare(b.nodeId));
}

/**
 * State as if `nodeId` were repaired now: same rule as a real `restored` event in deriveState,
 * so "Fix this first" promises exactly what a repair delivers. Use for the before/after view:
 * computeCascade(scenario, stateAfterRepair(...), now). Never modifies `state`.
 */
export function stateAfterRepair(scenario: Scenario, state: StateMap, nodeId: NodeId, now: number): StateMap {
  const fixed: StateMap = {};
  for (const [k, v] of Object.entries(state)) fixed[k] = { ...v };
  fixed[nodeId] = { status: "working", reportedAt: now, confidence: 1, restored: true };
  clearDownstream(scenario, fixed, nodeId, now, () => ({ status: "working", reportedAt: now, confidence: 1 }));
  return fixed;
}

export interface RestorationEntry {
  nodeId: NodeId;
  servicesSaved: number;
  saves: NodeId[];
}

/**
 * For each node reported failed: restore it now and count the other services that
 * no longer fail within the horizon. Best repair first.
 */
export function restorationPlan(
  scenario: Scenario,
  state: StateMap,
  now: number,
  horizonMinutes = 12 * 60,
): RestorationEntry[] {
  const horizon = now + horizonMinutes * MIN;
  const base = computeCascade(scenario, state, now);
  const atRisk = (p: Prediction | undefined) => p?.failAt !== undefined && p.failAt <= horizon;

  const candidates = scenario.nodes.filter((n) => state[n.id]?.status === "failed").map((n) => n.id);
  const out = candidates.map((id) => {
    const res = computeCascade(scenario, stateAfterRepair(scenario, state, id, now), now);
    const saves = scenario.nodes
      .map((n) => n.id)
      .filter((nid) => nid !== id && atRisk(base[nid]) && !atRisk(res[nid]));
    return { nodeId: id, servicesSaved: saves.length, saves };
  });
  return out.sort((a, b) => b.servicesSaved - a.servicesSaved || a.nodeId.localeCompare(b.nodeId));
}
