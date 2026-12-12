import { versionVector, type DeviceId, type DominoEvent, type NodeId, type VersionVector } from "@domino/engine";
import { NearbyTransport } from "../plugins/nearby";
import { SyncHub, type MeshTransport } from "../sync/hub";
import { LanSync } from "../sync/lan";
import type { KV } from "./kv";
import { EventStore, loadSettings, saveSettings, type Identity, type Settings } from "./store";

export const HEARTBEAT_MS = 60_000;
export const RECEIPT_BEAT_MS = 2_000;

/** Everything the app runs on, wired together once per launch. */
export class Runtime {
  store: EventStore;
  hub: SyncHub;
  lan: LanSync;
  nearby: MeshTransport;
  settings!: Settings;
  private heartbeat?: ReturnType<typeof setInterval>;
  private receiptBeat?: ReturnType<typeof setTimeout>;
  private unsub?: () => void;

  constructor(
    private kv: KV,
    identity: Identity,
    transport: MeshTransport = new NearbyTransport(),
  ) {
    this.store = new EventStore(kv, identity);
    this.nearby = transport;
    this.hub = new SyncHub(this.store, transport);
    this.lan = new LanSync(this.store, "");
  }

  async start() {
    await this.store.load();
    this.settings = await loadSettings(this.kv);
    if (this.settings.nearbyEnabled) await this.hub.start();
    if (this.settings.baseStationUrl) this.lan.setUrl(this.settings.baseStationUrl);
    this.beat();
    this.heartbeat = setInterval(() => this.beat(), HEARTBEAT_MS);
    // Receipts spread through relays: ~2 s after someone else's events arrive, send an extra heartbeat
    // (with `seen`), so their sender learns we have them without waiting a minute. Debounced.
    this.unsub = this.store.subscribe((c) => {
      if (c.kind !== "remote" || !c.events.some((e) => e.kind !== "heartbeat")) return;
      clearTimeout(this.receiptBeat);
      this.receiptBeat = setTimeout(() => this.beat(), RECEIPT_BEAT_MS);
    });
  }

  /** Everything this device knows directly about who has what (peers' hellos + the base station). */
  directVectors(): Record<DeviceId, VersionVector> {
    return { ...this.hub.directVectors(), ...this.lan.directVectors() };
  }

  /** "I'm alive", plus the services this device has reported on (for Silence as Signal). */
  beat() {
    const me = this.store.identity.deviceId;
    const area: NodeId[] = [];
    for (let i = this.store.events.length - 1; i >= 0 && area.length < 5; i--) {
      const e: DominoEvent = this.store.events[i];
      if (e.deviceId === me && (e.kind === "report" || e.kind === "restored") && !area.includes(e.nodeId)) area.push(e.nodeId);
    }
    this.store.append({ kind: "heartbeat", deviceName: this.store.identity.deviceName, area, seen: versionVector(this.store.events) });
  }

  async updateSettings(patch: Partial<Settings>) {
    this.settings = { ...this.settings, ...patch };
    await saveSettings(this.kv, this.settings);
    if (patch.baseStationUrl !== undefined) this.lan.setUrl(this.settings.baseStationUrl);
    if (patch.nearbyEnabled !== undefined) {
      if (patch.nearbyEnabled && !this.hub.running) await this.hub.start();
      if (!patch.nearbyEnabled && this.hub.running) await this.hub.stop();
    }
  }

  stop() {
    clearInterval(this.heartbeat);
    clearTimeout(this.receiptBeat);
    this.unsub?.();
    this.lan.stop();
    this.hub.stop();
  }
}
