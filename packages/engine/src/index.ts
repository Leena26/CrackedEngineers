// Domino engine: pure TS, zero deps. Shared by the Android app and the dashboard.
// Cascade rule (plan.md 2.3): a node fails at the earliest time any required group has
// ALL its members failed, plus bufferMinutes. Reported failed = fails at report time.
// Reported with backupRunning = already on buffer from report time. Fixpoint iteration.

import type {
  DeviceId, DominoEvent, NodeId, NodeState, Prediction, RestorationEntry, Scenario,
  SilenceEntry, SpofEntry,
} from "./types";

export * from "./types";

export const MINUTE = 60_000;
export const DECAY_FULL_MS = 10 * MINUTE;
export const DECAY_FLOOR_MS = 60 * MINUTE;
export const DECAY_FLOOR = 0.2;
export const STALE_CONFIDENCE = 0.4;
export const DEFAULT_HORIZON_MS = 12 * 60 * MINUTE;
export const DEFAULT_SILENCE_MS = 3 * MINUTE;

// ---------------------------------------------------------------- events / sync

/** Total order on events: (ts, id). */
export function compareEvents(a: DominoEvent, b: DominoEvent): number {
  if (a.ts !== b.ts) return a.ts - b.ts;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Union by id, sorted (ts, id). Commutative, associative, idempotent. Inputs untouched. */
export function mergeEvents(a: DominoEvent[], b: DominoEvent[]): DominoEvent[] {
  const byId = new Map<string, DominoEvent>();
  for (const e of [...a, ...b]) {
    const prev = byId.get(e.id);
    // Same id should mean same event. If not, pick deterministically so merge stays commutative.
    if (!prev || JSON.stringify(e) < JSON.stringify(prev)) byId.set(e.id, e);
  }
  return [...byId.values()].sort(compareEvents);
}

/**
 * Per device, the highest seq such that we hold EVERY seq from 1..n (contiguous).
 * Contract says "highest seq seen"; contiguous is equal whenever logs have no gaps and is
 * safe when a pushed event was lost (a gap gets re-sent instead of skipped forever).
 */
export function versionVector(events: DominoEvent[]): Record<DeviceId, number> {
  const seqs = new Map<DeviceId, Set<number>>();
  for (const e of events) {
    let s = seqs.get(e.deviceId);
    if (!s) seqs.set(e.deviceId, (s = new Set()));
    s.add(e.seq);
  }
  const out: Record<DeviceId, number> = {};
  for (const [d, s] of seqs) {
    let n = 0;
    while (s.has(n + 1)) n++;
    out[d] = n;
  }
  return out;
}

/** What to send a peer whose vector is `theirVector`. May include harmless duplicates after gaps. */
export function missingFor(events: DominoEvent[], theirVector: Record<DeviceId, number>): DominoEvent[] {
  return events.filter((e) => e.seq > (theirVector[e.deviceId] ?? 0));
}

/** Events after the latest reset (the reset itself excluded). */
export function activeEvents(events: DominoEvent[]): DominoEvent[] {
  const sorted = [...events].sort(compareEvents);
  let start = 0;
  sorted.forEach((e, i) => { if (e.kind === "reset") start = i + 1; });
  return sorted.slice(start);
}

// ---------------------------------------------------------------- state

/** 1 under 10 min, linear to 0.2 at 60 min, 0.2 after. */
export function confidenceFor(ageMs: number): number {
  if (ageMs <= DECAY_FULL_MS) return 1;
  if (ageMs >= DECAY_FLOOR_MS) return DECAY_FLOOR;
  return 1 - ((ageMs - DECAY_FULL_MS) / (DECAY_FLOOR_MS - DECAY_FULL_MS)) * (1 - DECAY_FLOOR);
}

/** Every node that (directly or through others) depends on `id`, ignoring AND/OR. */
function downstreamOf(scenario: Scenario, id: NodeId): Set<NodeId> {
  const out = new Set<NodeId>();
  const queue = [id];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const n of scenario.nodes) {
      if (out.has(n.id) || n.id === id) continue;
      if (n.dependsOn.some((g) => g.anyOf.includes(cur))) { out.add(n.id); queue.push(n.id); }
    }
  }
  return out;
}

/**
 * Latest report/restored per node by (ts, id) wins; unreported nodes are working, confidence 1.
 * A `restored` on X also clears OLDER downstream "failed" / "on backup" reports: their supply is back,
 * so they go back to whatever the cascade derives (still failed if another supply is down).
 * Any report filed after the restore still wins.
 */
export function deriveState(scenario: Scenario, events: DominoEvent[], now: number): Record<NodeId, NodeState> {
  const state: Record<NodeId, NodeState> = {};
  for (const n of scenario.nodes) state[n.id] = { status: "working", confidence: 1 };
  const downstream = new Map<NodeId, Set<NodeId>>();
  for (const e of activeEvents(events)) {
    if (!(e.kind === "report" || e.kind === "restored") || !state[e.nodeId]) continue;
    const s: NodeState = {
      status: e.kind === "restored" ? "working" : e.status,
      reportedAt: e.ts,
      byDevice: e.deviceId,
      confidence: confidenceFor(now - e.ts),
    };
    if (e.kind === "report" && e.backupRunning) s.backupRunning = true;
    state[e.nodeId] = s;

    if (e.kind === "restored") {
      if (!downstream.has(e.nodeId)) downstream.set(e.nodeId, downstreamOf(scenario, e.nodeId));
      for (const d of downstream.get(e.nodeId)!) {
        const ds = state[d];
        if ((ds.status === "failed" || ds.backupRunning) && (ds.reportedAt ?? -Infinity) <= e.ts) {
          state[d] = { status: "working", reportedAt: e.ts, byDevice: e.deviceId, confidence: confidenceFor(now - e.ts) };
        }
      }
    }
  }
  return state;
}

// ---------------------------------------------------------------- cascade

interface Fail { at: number; cause: NodeId[] }

/** Core fixpoint: earliest fail time per node (Infinity = never) and the chain that causes it. */
function cascadeTimes(scenario: Scenario, state: Record<NodeId, NodeState>, now: number): Map<NodeId, Fail> {
  const nodes = scenario.nodes;
  const fail = new Map<NodeId, Fail>();
  const base = new Map<NodeId, Fail>();

  for (const n of nodes) {
    const s = state[n.id];
    let b: Fail = { at: Infinity, cause: [] };
    if (s?.status === "failed") b = { at: s.reportedAt ?? now, cause: [n.id] };
    else if (s?.backupRunning) b = { at: (s.reportedAt ?? now) + n.bufferMinutes * MINUTE, cause: [n.id] };
    base.set(n.id, b);
    fail.set(n.id, b);
  }

  // Fail times only ever decrease, so this converges; the cap is belt and braces for cycles.
  const maxIter = nodes.length * 2 + 5;
  for (let iter = 0; iter < maxIter; iter++) {
    let changed = false;
    for (const n of nodes) {
      let best = base.get(n.id)!;
      for (const g of n.dependsOn) {
        if (g.anyOf.length === 0) continue;
        // A group fails when its LAST member fails; that member is the cause.
        let groupAt = -Infinity;
        let driver: NodeId | null = null;
        for (const m of g.anyOf) {
          const f = fail.get(m);
          const at = f ? f.at : Infinity; // unknown id = never fails
          if (at > groupAt) { groupAt = at; driver = m; }
        }
        if (groupAt === Infinity || driver === null) continue;
        const at = groupAt + n.bufferMinutes * MINUTE;
        if (at < best.at) {
          const chain = fail.get(driver)!.cause;
          best = { at, cause: chain.includes(n.id) ? chain : [...chain, n.id] };
        }
      }
      const cur = fail.get(n.id)!;
      if (best.at < cur.at) { fail.set(n.id, best); changed = true; }
    }
    if (!changed) break;
  }
  return fail;
}

function toPredictions(
  scenario: Scenario, state: Record<NodeId, NodeState>, fail: Map<NodeId, Fail>, now: number, inferred: boolean,
): Record<NodeId, Prediction> {
  const out: Record<NodeId, Prediction> = {};
  for (const n of scenario.nodes) {
    const f = fail.get(n.id)!;
    if (Number.isFinite(f.at)) {
      out[n.id] = {
        status: f.at <= now ? "failed" : "struggling",
        failAt: f.at,
        minutesLeft: Math.max(0, Math.ceil((f.at - now) / MINUTE)),
        cause: f.cause,
        inferred,
      };
    } else {
      const s = state[n.id]?.status;
      out[n.id] = { status: s === "struggling" || s === "unknown" ? s : "working", cause: [], inferred };
    }
  }
  return out;
}

export function computeCascade(scenario: Scenario, state: Record<NodeId, NodeState>, now: number): Record<NodeId, Prediction> {
  return toPredictions(scenario, state, cascadeTimes(scenario, state, now), now, false);
}

/** "What if these broke now?" Never modifies `state`. Changed predictions are marked inferred. */
export function whatIf(
  scenario: Scenario, state: Record<NodeId, NodeState>, breakIds: NodeId[], now: number,
): Record<NodeId, Prediction> {
  const real = computeCascade(scenario, state, now);
  const copy: Record<NodeId, NodeState> = { ...state };
  for (const id of breakIds) {
    if (copy[id]?.status === "failed") continue; // already failed: keep its real time
    copy[id] = { status: "failed", reportedAt: now, confidence: 1 };
  }
  const hypo = computeCascade(scenario, copy, now);
  for (const id of Object.keys(hypo)) {
    const r = real[id], h = hypo[id];
    if (breakIds.includes(id) || r.failAt !== h.failAt || r.status !== h.status) h.inferred = true;
  }
  return hypo;
}

/** For each node: which nodes eventually fail if it ALONE fails, and how many of those are critical. */
export function singlePointsOfFailure(scenario: Scenario): SpofEntry[] {
  const healthy: Record<NodeId, NodeState> = {};
  for (const n of scenario.nodes) healthy[n.id] = { status: "working", confidence: 1 };
  const critical = new Set(scenario.nodes.filter((n) => n.critical).map((n) => n.id));
  const out: SpofEntry[] = scenario.nodes.map((n) => {
    const fail = cascadeTimes(scenario, { ...healthy, [n.id]: { status: "failed", reportedAt: 0, confidence: 1 } }, 0);
    const dependents = scenario.nodes.map((m) => m.id).filter((id) => id !== n.id && Number.isFinite(fail.get(id)!.at));
    return { nodeId: n.id, dependentCriticalCount: dependents.filter((d) => critical.has(d)).length, dependents };
  });
  return out.sort((a, b) =>
    b.dependentCriticalCount - a.dependentCriticalCount ||
    b.dependents.length - a.dependents.length ||
    (a.nodeId < b.nodeId ? -1 : 1));
}

/** State with one node marked working again (for restoration / before-after views). Input untouched. */
export function withRestored(state: Record<NodeId, NodeState>, nodeId: NodeId, now: number): Record<NodeId, NodeState> {
  return { ...state, [nodeId]: { status: "working", reportedAt: now, confidence: 1 } };
}

/**
 * State after repairing `nodeId` now: it is working again, and anything downstream of it that
 * was reported "on backup" stops draining its backup (its supply is back).
 * Use this for the before/after view: computeCascade(scenario, stateAfterRepair(...), now).
 */
export function stateAfterRepair(
  scenario: Scenario, state: Record<NodeId, NodeState>, nodeId: NodeId, now: number,
): Record<NodeId, NodeState> {
  // Same rule as a real `restored` event in deriveState, so "Fix this first" promises what a repair delivers.
  const out = withRestored(state, nodeId, now);
  for (const id of downstreamOf(scenario, nodeId)) {
    const s = out[id];
    if (s && (s.status === "failed" || s.backupRunning) && (s.reportedAt ?? -Infinity) <= now) {
      out[id] = { status: "working", reportedAt: now, confidence: 1 };
    }
  }
  return out;
}

/**
 * For each node reported failed: if it were fixed now, how many OTHER services that would
 * fail before now + horizon no longer do. Ranked most-saved first.
 */
export function restorationPlan(
  scenario: Scenario, state: Record<NodeId, NodeState>, now: number, horizonMs = DEFAULT_HORIZON_MS,
): RestorationEntry[] {
  const before = cascadeTimes(scenario, state, now);
  const doomed = (f: Map<NodeId, Fail>, id: NodeId) => f.get(id)!.at <= now + horizonMs;
  const out: RestorationEntry[] = [];
  for (const n of scenario.nodes) {
    if (state[n.id]?.status !== "failed") continue;
    const after = cascadeTimes(scenario, stateAfterRepair(scenario, state, n.id, now), now);
    const saves = scenario.nodes.map((m) => m.id).filter((id) => id !== n.id && doomed(before, id) && !doomed(after, id));
    out.push({ nodeId: n.id, servicesSaved: saves.length, saves });
  }
  return out.sort((a, b) => b.servicesSaved - a.servicesSaved || (a.nodeId < b.nodeId ? -1 : 1));
}

/**
 * Silence as Signal: devices that have sent heartbeats but nothing for > thresholdMs.
 * `area` is from the device's latest heartbeat. Feed areas to whatIf() for inferred predictions.
 */
export function inferSilence(
  _scenario: Scenario, events: DominoEvent[], now: number, opts: { thresholdMs?: number } = {},
): SilenceEntry[] {
  const threshold = opts.thresholdMs ?? DEFAULT_SILENCE_MS;
  const last = new Map<DeviceId, number>();
  const area = new Map<DeviceId, NodeId[]>();
  for (const e of activeEvents(events)) {
    last.set(e.deviceId, Math.max(last.get(e.deviceId) ?? -Infinity, e.ts));
    if (e.kind === "heartbeat") area.set(e.deviceId, e.area ?? []);
  }
  const out: SilenceEntry[] = [];
  for (const [deviceId, a] of area) {
    const silentForMs = now - last.get(deviceId)!;
    if (silentForMs > threshold) out.push({ area: a, deviceId, silentForMs });
  }
  return out.sort((x, y) => y.silentForMs - x.silentForMs);
}
