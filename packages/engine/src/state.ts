import { compareEvents } from "./sync";
import type { DominoEvent, NodeId, NodeState, Scenario, StateMap } from "./types";

export const DECAY_FRESH_MS = 10 * 60_000;
export const DECAY_STALE_MS = 60 * 60_000;
export const DECAY_FLOOR = 0.2;
/** Below this the UI shows "old report". */
export const STALE_THRESHOLD = 0.4;

/** 1 for reports younger than 10 min, then linear down to 0.2 at 60 min. */
export function confidenceForAge(ageMs: number): number {
  if (ageMs <= DECAY_FRESH_MS) return 1;
  if (ageMs >= DECAY_STALE_MS) return DECAY_FLOOR;
  const f = (ageMs - DECAY_FRESH_MS) / (DECAY_STALE_MS - DECAY_FRESH_MS);
  return 1 - f * (1 - DECAY_FLOOR);
}

/** Events after the latest reset, sorted. */
export function activeEvents(events: readonly DominoEvent[]): DominoEvent[] {
  const sorted = [...events].sort(compareEvents);
  let start = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].kind === "reset") {
      start = i + 1;
      break;
    }
  }
  return sorted.slice(start);
}

/** Every node that (directly or through others) depends on `id`, ignoring AND/OR. */
export function downstreamOf(scenario: Scenario, id: NodeId): Set<NodeId> {
  const out = new Set<NodeId>();
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of scenario.nodes) {
      if (out.has(n.id) || n.id === id) continue;
      if (n.dependsOn.some((g) => g.anyOf.includes(cur))) {
        out.add(n.id);
        queue.push(n.id);
      }
    }
  }
  return out;
}

/**
 * A repair of `nodeId` at `at`: older "failed" or "on backup" reports downstream of it are cleared
 * (their supply is back), so the cascade re-derives them: still failed if another supply is down.
 * Mutates `state`; callers pass a copy.
 */
export function clearDownstream(scenario: Scenario, state: StateMap, nodeId: NodeId, at: number, fresh: (id: NodeId) => NodeState): void {
  for (const d of downstreamOf(scenario, nodeId)) {
    const s = state[d];
    if (s && (s.status === "failed" || s.backupRunning) && (s.reportedAt ?? -Infinity) <= at) state[d] = fresh(d);
  }
}

/**
 * Latest report or restore per node wins, by (ts, id). Unreported nodes are working (healthy town).
 * A `restored` on X also clears older downstream failed / on-backup reports (see clearDownstream);
 * any report filed after the restore still wins.
 */
export function deriveState(scenario: Scenario, events: readonly DominoEvent[], now: number): StateMap {
  const state: StateMap = {};
  for (const n of scenario.nodes) state[n.id] = { status: "working", confidence: 1 };

  for (const e of activeEvents(events)) {
    if (e.kind !== "report" && e.kind !== "restored") continue;
    if (!state[e.nodeId]) continue; // unknown node id: ignore rather than crash
    const confidence = confidenceForAge(Math.max(0, now - e.ts));
    if (e.kind === "report") {
      state[e.nodeId] = {
        status: e.status,
        reportedAt: e.ts,
        byDevice: e.deviceId,
        confidence,
        backupRunning: e.backupRunning,
        note: e.note,
      };
    } else {
      state[e.nodeId] = { status: "working", reportedAt: e.ts, byDevice: e.deviceId, confidence, restored: true };
      clearDownstream(scenario, state, e.nodeId, e.ts, () => ({ status: "working", reportedAt: e.ts, byDevice: e.deviceId, confidence }));
    }
  }
  return state;
}
