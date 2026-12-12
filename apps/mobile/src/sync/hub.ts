import { chunkEvents, missingFor, parseWire, versionVector, type DeviceId, type WireMsg } from "@domino/engine";
import type { EventStore } from "../lib/store";

/** Anything that can move strings between nearby devices (Nearby Connections, or a fake in tests). */
export interface MeshTransport {
  start(name: string): Promise<void>;
  stop(): Promise<void>;
  send(peerId: string, data: string): Promise<void>;
  onPeerUp(cb: (peerId: string, name: string) => void): void;
  onPeerDown(cb: (peerId: string) => void): void;
  onMessage(cb: (peerId: string, data: string) => void): void;
}

export interface PeerInfo {
  peerId: string;
  name: string;
  deviceId?: DeviceId;
  connectedAt: number;
}

/** Endpoint names are "Display name|deviceId" so names stay unique on the radio. */
export function encodeEndpointName(name: string, deviceId: string) {
  return `${name.replace(/\|/g, "/")}|${deviceId}`;
}
export function decodeEndpointName(raw: string): { name: string; deviceId?: string } {
  const i = raw.lastIndexOf("|");
  return i < 0 ? { name: raw } : { name: raw.slice(0, i), deviceId: raw.slice(i + 1) };
}

/**
 * Store-and-forward sync over a mesh (plan.md 2.4):
 * on connect send hello(vector); answer a hello with the events the peer is missing;
 * merge incoming events and relay the new ones to every other peer; push local
 * events to everyone at once; repeat hello now and then to heal dropped messages.
 */
export class SyncHub {
  peers = new Map<string, PeerInfo>();
  lastSyncAt?: number;
  private listeners = new Set<() => void>();
  private timer?: ReturnType<typeof setInterval>;
  private unsub?: () => void;
  running = false;

  constructor(
    private store: EventStore,
    private transport: MeshTransport,
    private opts: { helloIntervalMs?: number; now?: () => number } = {},
  ) {
    transport.onPeerUp((peerId, raw) => {
      const { name, deviceId } = decodeEndpointName(raw);
      this.peers.set(peerId, { peerId, name, deviceId, connectedAt: this.now() });
      if (deviceId) store.learnName(deviceId, name);
      this.sendHello(peerId);
      this.changed();
    });
    transport.onPeerDown((peerId) => {
      this.peers.delete(peerId);
      this.changed();
    });
    transport.onMessage((peerId, data) => this.handle(peerId, data));
  }

  async start(): Promise<void> {
    const { deviceName, deviceId } = this.store.identity;
    await this.transport.start(encodeEndpointName(deviceName, deviceId));
    this.running = true;
    if (!this.unsub) {
      this.unsub = this.store.subscribe((c) => {
        if (c.kind === "local") this.broadcast({ type: "events", events: c.events });
      });
    }
    if (!this.timer && this.opts.helloIntervalMs !== 0) {
      this.timer = setInterval(() => this.helloAll(), this.opts.helloIntervalMs ?? 15_000);
    }
    this.changed();
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
    this.unsub?.();
    this.unsub = undefined;
    this.peers.clear();
    await this.transport.stop();
    this.changed();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  helloAll() {
    for (const id of this.peers.keys()) this.sendHello(id);
  }

  private now() {
    return (this.opts.now ?? Date.now)();
  }

  private sendHello(peerId: string) {
    const { deviceId, deviceName } = this.store.identity;
    this.send(peerId, { type: "hello", deviceId, deviceName, vector: versionVector(this.store.events) });
  }

  private send(peerId: string, msg: WireMsg) {
    if (msg.type === "events") {
      for (const chunk of chunkEvents(msg.events)) {
        this.transport.send(peerId, JSON.stringify({ type: "events", events: chunk })).catch(() => {});
      }
    } else {
      this.transport.send(peerId, JSON.stringify(msg)).catch(() => {});
    }
  }

  private broadcast(msg: WireMsg, except?: string) {
    for (const id of this.peers.keys()) if (id !== except) this.send(id, msg);
  }

  private handle(peerId: string, data: string) {
    const msg = parseWire(data);
    if (!msg) return;
    const peer = this.peers.get(peerId);
    if (msg.type === "hello") {
      if (peer) {
        peer.deviceId = msg.deviceId;
        peer.name = msg.deviceName;
      }
      this.store.learnName(msg.deviceId, msg.deviceName);
      const missing = missingFor(this.store.events, msg.vector);
      if (missing.length) this.send(peerId, { type: "events", events: missing });
      this.lastSyncAt = this.now();
    } else {
      const added = this.store.mergeIn(msg.events, peer?.name ?? "nearby device");
      this.lastSyncAt = this.now();
      if (added.length) this.broadcast({ type: "events", events: added }, peerId); // relay
    }
    this.changed();
  }

  private changed() {
    for (const l of this.listeners) l();
  }
}
