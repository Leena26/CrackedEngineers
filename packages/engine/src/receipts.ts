// Delivery receipts: who has a given event, worked out from version vectors devices already share.
import type { DeviceId, DominoEvent, HeartbeatEvent, VersionVector } from "./types";

/** The base station / dashboard, as one participant (same id the dashboard uses for check requests). */
export const CONTROL_ROOM = "control-room";

const has = (v: VersionVector | undefined, e: DominoEvent) => (v?.[e.deviceId] ?? 0) >= e.seq;

/** Each device's newest heartbeat (by ts, then id). */
function latestHeartbeats(events: readonly DominoEvent[]): Map<DeviceId, HeartbeatEvent> {
  const out = new Map<DeviceId, HeartbeatEvent>();
  for (const e of events) {
    if (e.kind !== "heartbeat") continue;
    const cur = out.get(e.deviceId);
    if (!cur || e.ts > cur.ts || (e.ts === cur.ts && e.id > cur.id)) out.set(e.deviceId, e);
  }
  return out;
}

/**
 * Who has event e, from (1) direct vectors we hold (peer hellos, the base station's /sync reply)
 * and (2) the latest heartbeat `seen` of every device (second-hand, spreads through relays).
 * Vectors are contiguous, so seq 3 with only 1..2 known means "not yet".
 * Never lists the creator. Sorted, no duplicates.
 */
export function receivedBy(
  e: DominoEvent,
  events: readonly DominoEvent[],
  direct: Record<DeviceId, VersionVector> = {},
): DeviceId[] {
  const out = new Set<DeviceId>();
  for (const [dev, v] of Object.entries(direct)) if (has(v, e)) out.add(dev);
  for (const [dev, hb] of latestHeartbeats(events)) if (has(hb.seen, e)) out.add(dev);
  out.delete(e.deviceId);
  return [...out].sort();
}

/** Devices that could receive reports: a heartbeat in the last `windowMs` (default 10 min), plus CONTROL_ROOM if asked. */
export function knownDevices(
  events: readonly DominoEvent[],
  now: number,
  opts: { windowMs?: number; includeControlRoom?: boolean } = {},
): DeviceId[] {
  const windowMs = opts.windowMs ?? 10 * 60_000;
  const out = new Set<DeviceId>();
  for (const [dev, hb] of latestHeartbeats(events)) if (now - hb.ts <= windowMs && dev !== CONTROL_ROOM) out.add(dev);
  if (opts.includeControlRoom) out.add(CONTROL_ROOM);
  return [...out].sort();
}
