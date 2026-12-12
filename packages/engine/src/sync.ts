import type { DeviceId, DominoEvent, VersionVector } from "./types";

export function compareEvents(a: DominoEvent, b: DominoEvent): number {
  if (a.ts !== b.ts) return a.ts - b.ts;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Union by id, sorted by (ts, id). Commutative, associative and idempotent. */
export function mergeEvents(a: readonly DominoEvent[], b: readonly DominoEvent[]): DominoEvent[] {
  const byId = new Map<string, DominoEvent>();
  for (const e of a) if (!byId.has(e.id)) byId.set(e.id, e);
  for (const e of b) if (!byId.has(e.id)) byId.set(e.id, e);
  return [...byId.values()].sort(compareEvents);
}

/**
 * Per device, the highest seq such that every seq 1..n is present.
 * Using the contiguous maximum (not the raw maximum) means a dropped message
 * leaves a gap that the next sync fills, instead of being lost forever.
 */
export function versionVector(events: readonly DominoEvent[]): VersionVector {
  const seen = new Map<DeviceId, Set<number>>();
  for (const e of events) {
    let s = seen.get(e.deviceId);
    if (!s) seen.set(e.deviceId, (s = new Set()));
    s.add(e.seq);
  }
  const v: VersionVector = {};
  for (const [dev, seqs] of seen) {
    let n = 0;
    while (seqs.has(n + 1)) n++;
    v[dev] = n;
  }
  return v;
}

/** Events a peer with `theirVector` may not have. Over-sending is harmless (merge is idempotent). */
export function missingFor(events: readonly DominoEvent[], theirVector: VersionVector): DominoEvent[] {
  return events.filter((e) => e.seq > (theirVector[e.deviceId] ?? 0));
}

/** Next seq for a device's own new event. */
export function nextSeq(events: readonly DominoEvent[], deviceId: DeviceId): number {
  let max = 0;
  for (const e of events) if (e.deviceId === deviceId && e.seq > max) max = e.seq;
  return max + 1;
}

/** Split a list of events into batches whose JSON stays under maxBytes (Nearby payloads cap at 32 KB). */
export function chunkEvents(events: readonly DominoEvent[], maxBytes = 24_000): DominoEvent[][] {
  const chunks: DominoEvent[][] = [];
  let cur: DominoEvent[] = [];
  let size = 2;
  for (const e of events) {
    const s = JSON.stringify(e).length + 1;
    if (cur.length && size + s > maxBytes) {
      chunks.push(cur);
      cur = [];
      size = 2;
    }
    cur.push(e);
    size += s;
  }
  if (cur.length) chunks.push(cur);
  return chunks;
}
