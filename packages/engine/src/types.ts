// Shared contract (plan.md section 2.2). Change only with agreement of all 3 devs.

export type NodeId = string;
export type DeviceId = string;
export type Status = "working" | "struggling" | "failed" | "unknown";

export type Sector = "power" | "telecoms" | "water" | "health" | "transport" | "fuel" | "gov";

export interface ServiceNode {
  id: NodeId;
  /** Plain words, shown on screen. */
  name: string;
  sector: Sector;
  /** Counts towards single-point-of-failure scores. */
  critical: boolean;
  /** Map coordinates, 0..1000 on both axes. */
  position: { x: number; y: number };
  /** Each group is REQUIRED; inside a group ANY one member is enough (OR). */
  dependsOn: { anyOf: NodeId[] }[];
  /** Minutes this node survives after losing a required group. 0 = fails immediately. */
  bufferMinutes: number;
  bufferLabel?: string;
}

export interface Scenario {
  id: string;
  name: string;
  nodes: ServiceNode[];
}

interface EventBase {
  /** `${deviceId}:${seq}`, globally unique without a server. */
  id: string;
  deviceId: DeviceId;
  /** Per-device counter starting at 1. */
  seq: number;
  /** Epoch ms. */
  ts: number;
}

export interface ReportEvent extends EventBase {
  kind: "report";
  nodeId: NodeId;
  status: Exclude<Status, "unknown">;
  backupRunning?: boolean;
  note?: string;
  /** Optional extra detail (METHANE-style). All additive: older devices ignore them. */
  details?: ReportDetails;
  /** Small JPEG data URL (kept under ~20 KB so it fits a Nearby payload). */
  photo?: string;
  /** Set when this event adds details to an earlier report (same status), so logs can merge them. */
  detailsFor?: string;
}

export type HowKnown = "seen" | "told" | "unsure";
export type PeopleAffected = "none" | "few" | "many" | "lots";
export type YesNoUnsure = "yes" | "no" | "unsure";

/** Based on the UK emergency-services METHANE checklist, in plain words. All optional. */
export interface ReportDetails {
  /** Source grading: how the reporter knows (Intelligence: reliability of the source). */
  howKnown?: HowKnown;
  hazards?: string[];
  peopleAffected?: PeopleAffected;
  injuries?: YesNoUnsure;
  /** Can emergency vehicles reach it? */
  access?: YesNoUnsure;
  location?: { lat: number; lng: number; accuracyM?: number };
}

export interface RestoredEvent extends EventBase {
  kind: "restored";
  nodeId: NodeId;
}

export interface HeartbeatEvent extends EventBase {
  kind: "heartbeat";
  deviceName: string;
  /** Nodes this device normally reports on (used by Silence as Signal). */
  area?: NodeId[];
  /** What this device had when it sent the heartbeat (for delivery receipts). Optional: older builds ignore it. */
  seen?: VersionVector;
}

export interface ResetEvent extends EventBase {
  kind: "reset";
  scenarioId: string;
}

/**
 * Tasking (the Direction stage of the intelligence cycle): "please check this service".
 * Additive: older devices ignore it. Answered when anyone files a report or fix for the
 * service after the request; no extra event is needed.
 */
export interface RequestEvent extends EventBase {
  kind: "request";
  nodeId: NodeId;
  note?: string;
}

/** The ONLY thing devices exchange. Append-only, never edited. */
export type DominoEvent = ReportEvent | RestoredEvent | HeartbeatEvent | ResetEvent | RequestEvent;

export interface NodeState {
  status: Status;
  reportedAt?: number;
  byDevice?: DeviceId;
  /** 0..1, decays with report age. 1 when there is no report (default healthy town). */
  confidence: number;
  backupRunning?: boolean;
  note?: string;
  /** True when the latest event for this node was a "restored". */
  restored?: boolean;
}

export type StateMap = Record<NodeId, NodeState>;

export interface Prediction {
  status: Status;
  /** Epoch ms; undefined = not predicted to fail. */
  failAt?: number;
  minutesLeft?: number;
  /** Chain from root cause to this node, e.g. ["substation-north","water-pump"]. */
  cause: NodeId[];
  /** True when from silence or what-if: show as lower confidence. */
  inferred: boolean;
}

export type PredictionMap = Record<NodeId, Prediction>;

export type VersionVector = Record<DeviceId, number>;
