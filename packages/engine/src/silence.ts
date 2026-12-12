import { activeEvents } from "./state";
import type { DeviceId, DominoEvent, NodeId, Scenario } from "./types";

export interface SilenceEntry {
  deviceId: DeviceId;
  deviceName: string;
  area: NodeId[];
  silentForMs: number;
  lastSeen: number;
}

/**
 * Silence as Signal (stretch): a device that was sending heartbeats and has gone quiet
 * for longer than thresholdMs suggests its area may have failed. Always an inference.
 */
export function inferSilence(
  scenario: Scenario,
  events: readonly DominoEvent[],
  now: number,
  opts: { thresholdMs?: number } = {},
): SilenceEntry[] {
  const threshold = opts.thresholdMs ?? 3 * 60_000;
  const known = new Set(scenario.nodes.map((n) => n.id));
  const last = new Map<DeviceId, { ts: number; name: string; area: NodeId[] }>();
  for (const e of activeEvents(events)) {
    if (e.kind !== "heartbeat") continue;
    last.set(e.deviceId, { ts: e.ts, name: e.deviceName, area: (e.area ?? []).filter((id) => known.has(id)) });
  }
  const out: SilenceEntry[] = [];
  for (const [deviceId, hb] of last) {
    const silentForMs = now - hb.ts;
    if (silentForMs > threshold && hb.area.length) {
      out.push({ deviceId, deviceName: hb.name, area: hb.area, silentForMs, lastSeen: hb.ts });
    }
  }
  return out.sort((a, b) => b.silentForMs - a.silentForMs);
}
