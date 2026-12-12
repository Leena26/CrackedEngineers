import { registerPlugin, type PluginListenerHandle } from "@capacitor/core";
import type { MeshTransport } from "../sync/hub";

export interface NearbyStatus {
  running: boolean;
  peers: { endpointId: string; name: string }[];
  locationEnabled?: boolean;
  missingPermissions?: string[];
}

export interface DominoNearbyPlugin {
  start(opts: { name: string }): Promise<void>;
  stop(): Promise<void>;
  send(opts: { endpointId: string; data: string }): Promise<void>;
  getStatus(): Promise<NearbyStatus>;
  addListener(ev: "peerConnected", fn: (e: { endpointId: string; name: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "peerLost", fn: (e: { endpointId: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "message", fn: (e: { endpointId: string; data: string }) => void): Promise<PluginListenerHandle>;
  addListener(ev: "log", fn: (e: { message: string }) => void): Promise<PluginListenerHandle>;
}

/** Native: Android Nearby Connections (Bluetooth + Wi-Fi Direct). Web: BroadcastChannel between tabs. */
export const DominoNearby = registerPlugin<DominoNearbyPlugin>("DominoNearby", {
  web: () => import("./nearby-web").then((m) => new m.DominoNearbyWeb()),
});

/** Adapts the plugin to the hub's MeshTransport. Retries start() until permissions are granted. */
export class NearbyTransport implements MeshTransport {
  private up?: (id: string, name: string) => void;
  private down?: (id: string) => void;
  private msg?: (id: string, data: string) => void;
  private handles: PluginListenerHandle[] = [];
  private retry?: ReturnType<typeof setTimeout>;
  lastError?: string;
  log: string[] = [];

  constructor(private plugin: DominoNearbyPlugin = DominoNearby) {}

  onPeerUp(cb: (id: string, name: string) => void) {
    this.up = cb;
  }
  onPeerDown(cb: (id: string) => void) {
    this.down = cb;
  }
  onMessage(cb: (id: string, data: string) => void) {
    this.msg = cb;
  }

  async start(name: string): Promise<void> {
    if (!this.handles.length) {
      this.handles.push(
        await this.plugin.addListener("peerConnected", (e) => this.up?.(e.endpointId, e.name)),
        await this.plugin.addListener("peerLost", (e) => this.down?.(e.endpointId)),
        await this.plugin.addListener("message", (e) => this.msg?.(e.endpointId, e.data)),
        await this.plugin.addListener("log", (e) => {
          this.log = [...this.log.slice(-30), e.message];
        }),
      );
    }
    try {
      await this.plugin.start({ name });
      this.lastError = undefined;
    } catch (e) {
      // Usually "permissions requested": try again once the user has answered.
      this.lastError = e instanceof Error ? e.message : String(e);
      clearTimeout(this.retry);
      this.retry = setTimeout(() => this.start(name).catch(() => {}), 3000);
    }
  }

  async stop(): Promise<void> {
    clearTimeout(this.retry);
    await this.plugin.stop().catch(() => {});
  }

  async send(peerId: string, data: string): Promise<void> {
    await this.plugin.send({ endpointId: peerId, data });
  }
}
