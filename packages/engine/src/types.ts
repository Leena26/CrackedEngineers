// Frozen contract (plan.md 2.2 / 2.3). Changing it needs all 3 devs + engine tests in the same commit.


export type NodeId = string;
export type DeviceId = string;
export type Status = "working" | "struggling" | "failed" | "unknown";

export interface ServiceNode {
  id: NodeId;
  name: string;
  sector: "power" | "telecoms" | "water" | "health" | "transport" | "fuel" | "gov";
  critical: boolean;
  position: { x: number; y: number }; // 0..1000
  /** Each group is REQUIRED. Inside a group, ANY one member is enough (OR). */
  dependsOn: { anyOf: NodeId[] }[];
  bufferMinutes: number;
  bufferLabel?: string;
}

export interface Scenario {
  id: string;
  name: string;
  nodes: ServiceNode[];
}

export type DominoEvent =
  | { kind: "report"; id: string; deviceId: DeviceId; seq: number; ts: number;
      nodeId: NodeId; status: Exclude<Status, "unknown">; backupRunning?: boolean; note?: string }
  | { kind: "restored"; id: string; deviceId: DeviceId; seq: number; ts: number; nodeId: NodeId }
  | { kind: "heartbeat"; id: string; deviceId: DeviceId; seq: number; ts: number;
      deviceName: string; area?: NodeId[] }
  | { kind: "reset"; id: string; deviceId: DeviceId; seq: number; ts: number; scenarioId: string };

export interface NodeState {
  status: Status;
  reportedAt?: number;
  byDevice?: DeviceId;
  confidence: number; // 0..1
  /** Additive (optional) to the contract: the latest report said a backup is running,
   *  so computeCascade treats the node as already on its buffer from reportedAt. */
  backupRunning?: boolean;
}

export interface Prediction {
  status: Status;
  failAt?: number;
  minutesLeft?: number;
  cause: NodeId[];
  inferred: boolean;
}

export interface SpofEntry {
  nodeId: NodeId;
  dependentCriticalCount: number;
  dependents: NodeId[];
}

export interface RestorationEntry {
  nodeId: NodeId;
  servicesSaved: number;
  saves: NodeId[];
}

export interface SilenceEntry {
  area: NodeId[];
  deviceId: DeviceId;
  silentForMs: number;
}
