// Wire format for device-to-device sync (plan.md 2.4). Same messages over Nearby and LAN.
import type { DeviceId, DominoEvent, VersionVector } from "./types";

export interface HelloMsg {
  type: "hello";
  deviceId: DeviceId;
  deviceName: string;
  vector: VersionVector;
}

export interface EventsMsg {
  type: "events";
  events: DominoEvent[];
}

export type WireMsg = HelloMsg | EventsMsg;

/**
 * Base station HTTP sync: POST /sync
 * The client sends what it thinks the server is missing (based on the vector from the
 * previous response; everything on first contact). The server merges, then replies with
 * missingFor(serverLog, req.vector) and its own vector.
 */
export interface LanSyncRequest {
  deviceId: DeviceId;
  deviceName: string;
  vector: VersionVector;
  events: DominoEvent[];
}

export interface LanSyncResponse {
  vector: VersionVector;
  events: DominoEvent[];
}

export function parseWire(raw: string): WireMsg | null {
  try {
    const m = JSON.parse(raw);
    if (m && m.type === "hello" && typeof m.deviceId === "string" && m.vector) return m as HelloMsg;
    if (m && m.type === "events" && Array.isArray(m.events)) return { type: "events", events: m.events.filter(isEvent) };
  } catch {
    /* ignore garbage */
  }
  return null;
}

export function isEvent(e: unknown): e is DominoEvent {
  if (!e || typeof e !== "object") return false;
  const o = e as Record<string, unknown>;
  return (
    typeof o.id === "string" &&
    typeof o.deviceId === "string" &&
    typeof o.seq === "number" &&
    typeof o.ts === "number" &&
    (o.kind === "report" || o.kind === "restored" || o.kind === "heartbeat" || o.kind === "reset" || o.kind === "request")
  );
}
