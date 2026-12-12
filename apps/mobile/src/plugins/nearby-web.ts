import { WebPlugin } from "@capacitor/core";
import type { DominoNearbyPlugin, NearbyStatus } from "./nearby";

type Frame =
  | { t: "announce" | "ack"; from: string; name: string; to?: string }
  | { t: "bye"; from: string }
  | { t: "data"; from: string; to: string; data: string };

/**
 * Browser stand-in for Nearby Connections: every open tab of the app on the same
 * origin is "nearby". Lets us test the mesh on a laptop without radios.
 */
export class DominoNearbyWeb extends WebPlugin implements DominoNearbyPlugin {
  private ch?: BroadcastChannel;
  private me = `web-${Math.random().toString(36).slice(2, 8)}`;
  private name = "";
  private peers = new Map<string, string>();

  async start(opts: { name: string }): Promise<void> {
    if (this.ch) return;
    this.name = opts.name;
    this.ch = new BroadcastChannel("domino-mesh");
    this.ch.onmessage = (ev) => this.onFrame(ev.data as Frame);
    this.post({ t: "announce", from: this.me, name: this.name });
    window.addEventListener("beforeunload", () => this.post({ t: "bye", from: this.me }));
  }

  async stop(): Promise<void> {
    this.post({ t: "bye", from: this.me });
    this.ch?.close();
    this.ch = undefined;
    for (const id of this.peers.keys()) this.notifyListeners("peerLost", { endpointId: id });
    this.peers.clear();
  }

  async send(opts: { endpointId: string; data: string }): Promise<void> {
    if (!this.peers.has(opts.endpointId)) throw new Error("not connected");
    this.post({ t: "data", from: this.me, to: opts.endpointId, data: opts.data });
  }

  async getStatus(): Promise<NearbyStatus> {
    return { running: !!this.ch, peers: [...this.peers].map(([endpointId, name]) => ({ endpointId, name })) };
  }

  private post(f: Frame) {
    this.ch?.postMessage(f);
  }

  private onFrame(f: Frame) {
    if (f.from === this.me) return;
    if (f.t === "announce" || (f.t === "ack" && f.to === this.me)) {
      if (f.t === "announce") this.post({ t: "ack", from: this.me, name: this.name, to: f.from });
      if (!this.peers.has(f.from)) {
        this.peers.set(f.from, f.name);
        this.notifyListeners("peerConnected", { endpointId: f.from, name: f.name });
      }
    } else if (f.t === "bye") {
      if (this.peers.delete(f.from)) this.notifyListeners("peerLost", { endpointId: f.from });
    } else if (f.t === "data" && f.to === this.me) {
      this.notifyListeners("message", { endpointId: f.from, data: f.data });
    }
  }
}
