import { CONTROL_ROOM, missingFor, versionVector, type LanSyncRequest, type LanSyncResponse, type VersionVector } from "@domino/engine";
import type { EventStore } from "../lib/store";

/**
 * LAN transport to the base station (laptop on a hotspot with no internet).
 * Every few seconds: POST /sync with what the server may lack; merge its reply.
 * Also the fallback transport if Nearby misbehaves.
 */
export class LanSync {
  lastOkAt?: number;
  lastError?: string;
  private serverVector: VersionVector = {};
  private timer?: ReturnType<typeof setInterval>;
  private inFlight = false;
  private listeners = new Set<() => void>();

  constructor(
    private store: EventStore,
    public url: string,
    private opts: { intervalMs?: number; fetchImpl?: typeof fetch; timeoutMs?: number; now?: () => number } = {},
  ) {}

  start() {
    if (this.timer || !this.url) return;
    this.tick();
    this.timer = setInterval(() => this.tick(), this.opts.intervalMs ?? 5000);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  setUrl(url: string) {
    this.url = url.trim().replace(/\/+$/, "");
    this.serverVector = {};
    this.lastOkAt = undefined;
    this.lastError = undefined;
    this.stop();
    if (this.url) this.start();
    this.changed();
  }

  /** What the base station has, as `{ "control-room": vector }`, once a sync has succeeded (delivery receipts). */
  directVectors(): Record<string, VersionVector> {
    return this.lastOkAt !== undefined ? { [CONTROL_ROOM]: this.serverVector } : {};
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** One sync round. Returns true on success. */
  async tick(): Promise<boolean> {
    if (!this.url || this.inFlight) return false;
    this.inFlight = true;
    const f = this.opts.fetchImpl ?? fetch;
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : undefined;
    const to = setTimeout(() => ctrl?.abort(), this.opts.timeoutMs ?? 4000);
    try {
      const { deviceId, deviceName } = this.store.identity;
      const body: LanSyncRequest = {
        deviceId,
        deviceName,
        vector: versionVector(this.store.events),
        events: missingFor(this.store.events, this.serverVector),
      };
      const res = await f(`${this.url}/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: ctrl?.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LanSyncResponse;
      this.serverVector = data.vector ?? {};
      if (Array.isArray(data.events) && data.events.length) this.store.mergeIn(data.events, "Base station");
      this.lastOkAt = (this.opts.now ?? Date.now)();
      this.lastError = undefined;
      return true;
    } catch (e) {
      this.lastError = e instanceof Error ? e.message : String(e);
      this.serverVector = {}; // resend everything next time; harmless
      return false;
    } finally {
      clearTimeout(to);
      this.inFlight = false;
      this.changed();
    }
  }

  private changed() {
    for (const l of this.listeners) l();
  }
}
