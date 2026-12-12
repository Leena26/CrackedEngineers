import { isEvent, mergeEvents, nextSeq, type DeviceId, type DominoEvent } from "@domino/engine";
import type { KV } from "./kv";

export const KEYS = {
  events: "domino.events",
  identity: "domino.identity",
  settings: "domino.settings",
};

export interface Identity {
  deviceId: DeviceId;
  deviceName: string;
}

export interface Settings {
  baseStationUrl: string;
  nearbyEnabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = { baseStationUrl: "", nearbyEnabled: true };

type DistributiveOmit<T, K extends keyof any> = T extends unknown ? Omit<T, K> : never;
export type NewEvent = DistributiveOmit<DominoEvent, "id" | "deviceId" | "seq" | "ts">;

export type StoreChange =
  | { kind: "local"; events: DominoEvent[] }
  | { kind: "remote"; events: DominoEvent[]; source: string };

export function makeDeviceId(): DeviceId {
  const rnd = Math.random().toString(36).slice(2, 8);
  return `dev-${rnd}`;
}

export async function loadIdentity(kv: KV): Promise<Identity | null> {
  const raw = await kv.get(KEYS.identity);
  if (!raw) return null;
  try {
    const id = JSON.parse(raw);
    if (typeof id.deviceId === "string" && typeof id.deviceName === "string") return id;
  } catch {
    /* fallthrough */
  }
  return null;
}

export async function saveIdentity(kv: KV, id: Identity): Promise<void> {
  await kv.set(KEYS.identity, JSON.stringify(id));
}

export async function loadSettings(kv: KV): Promise<Settings> {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse((await kv.get(KEYS.settings)) ?? "{}") };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(kv: KV, s: Settings): Promise<void> {
  await kv.set(KEYS.settings, JSON.stringify(s));
}

/**
 * The device's append-only event log. Every change is saved straight away, so a
 * killed app loses nothing. Local appends and merged remote events are announced
 * to subscribers (the sync hub, and the UI).
 */
export class EventStore {
  events: DominoEvent[] = [];
  /** deviceId -> human name, learned from heartbeats and hello messages. */
  names = new Map<DeviceId, string>();
  /** eventId -> how it reached this device (shown in the reports log). Not persisted. */
  received = new Map<string, { source: string; at: number }>();
  private listeners = new Set<(c: StoreChange) => void>();
  private saving: Promise<void> = Promise.resolve();

  constructor(
    private kv: KV,
    public identity: Identity,
    private now: () => number = Date.now,
  ) {
    this.names.set(identity.deviceId, identity.deviceName);
  }

  async load(): Promise<void> {
    const raw = await this.kv.get(KEYS.events);
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) this.events = mergeEvents(parsed.filter(isEvent), []);
    } catch {
      this.events = [];
    }
    this.learnNames(this.events);
  }

  subscribe(fn: (c: StoreChange) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  nameOf(deviceId: DeviceId): string {
    return this.names.get(deviceId) ?? deviceId;
  }

  learnName(deviceId: DeviceId, name: string) {
    if (name) this.names.set(deviceId, name);
  }

  append(body: NewEvent): DominoEvent {
    const { deviceId } = this.identity;
    const seq = nextSeq(this.events, deviceId);
    const ev = { ...body, id: `${deviceId}:${seq}`, deviceId, seq, ts: this.now() } as DominoEvent;
    this.events = mergeEvents(this.events, [ev]);
    this.learnNames([ev]);
    this.persist();
    this.emit({ kind: "local", events: [ev] });
    return ev;
  }

  /** Merge events from elsewhere. Returns only the ones that were new. */
  mergeIn(incoming: DominoEvent[], source: string): DominoEvent[] {
    const have = new Set(this.events.map((e) => e.id));
    const added = incoming.filter((e) => isEvent(e) && !have.has(e.id));
    if (!added.length) return [];
    const unique = mergeEvents(added, []);
    const at = this.now();
    for (const e of unique) this.received.set(e.id, { source, at });
    this.events = mergeEvents(this.events, unique);
    this.learnNames(unique);
    this.persist();
    this.emit({ kind: "remote", events: unique, source });
    return unique;
  }

  /** Resolves when every save so far is on disk. */
  flush(): Promise<void> {
    return this.saving;
  }

  private learnNames(events: DominoEvent[]) {
    for (const e of events) if (e.kind === "heartbeat") this.names.set(e.deviceId, e.deviceName);
  }

  private persist() {
    const snapshot = JSON.stringify(this.events);
    this.saving = this.saving.then(() => this.kv.set(KEYS.events, snapshot)).catch(() => {});
  }

  private emit(c: StoreChange) {
    for (const l of this.listeners) l(c);
  }
}
