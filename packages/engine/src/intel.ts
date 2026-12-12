// Intelligence helpers: tasking (Direction) and corroboration (weighing sources).
import { activeEvents } from "./state";
import type { DeviceId, DominoEvent, NodeId, ReportEvent, RequestEvent, RestoredEvent, Scenario, Status } from "./types";

// ---------------------------------------------------------------- tasking

export interface CheckRequest {
  request: RequestEvent;
  /** The first report or fix filed for that service after the request, if any. */
  answer?: ReportEvent | RestoredEvent;
}

/** All check requests since the last reset, newest first, each with its answer if there is one. */
export function checkRequests(events: readonly DominoEvent[]): CheckRequest[] {
  const active = activeEvents(events);
  const out: CheckRequest[] = [];
  for (const e of active) {
    if (e.kind !== "request") continue;
    const answer = active.find(
      (a): a is ReportEvent | RestoredEvent => (a.kind === "report" || a.kind === "restored") && a.nodeId === e.nodeId && a.ts > e.ts,
    );
    out.push({ request: e, answer });
  }
  return out.reverse();
}

// ---------------------------------------------------------------- corroboration

export type CorroborationLevel =
  /** nobody has reported on it */
  | "none"
  /** one device, first-hand or with no source given */
  | "single"
  /** two or more independent devices agree */
  | "confirmed"
  /** only second-hand / unsure reports, from one device */
  | "unverified"
  /** devices currently disagree */
  | "disputed";

export interface Corroboration {
  level: CorroborationLevel;
  /** What the latest report says (restored counts as working). */
  status?: Exclude<Status, "unknown">;
  /** Devices whose latest word agrees with the current status. */
  agree: DeviceId[];
  /** Devices whose latest word disagrees, with what they said. */
  disagree: { deviceId: DeviceId; status: Exclude<Status, "unknown"> }[];
  /** How many agreeing devices saw it themselves or sent a photo. */
  firstHand: number;
}

interface Word {
  status: Exclude<Status, "unknown">;
  ts: number;
  firstHand: boolean;
  secondHand: boolean;
}

/**
 * Treat each report as evidence from a source, not as the truth.
 * For every service: each device's latest word (a later "details" copy from the same device
 * adds its source grading), then count independent devices that agree or disagree with
 * the current status. One second-hand voice is "unverified"; two agreeing devices are "confirmed".
 */
export function corroborate(scenario: Scenario, events: readonly DominoEvent[]): Record<NodeId, Corroboration> {
  const words = new Map<NodeId, Map<DeviceId, Word>>();
  for (const e of activeEvents(events)) {
    if (e.kind !== "report" && e.kind !== "restored") continue;
    let byDevice = words.get(e.nodeId);
    if (!byDevice) words.set(e.nodeId, (byDevice = new Map()));
    const status = e.kind === "restored" ? "working" : e.status;
    const prev = byDevice.get(e.deviceId);
    const known = e.kind === "report" ? e.details?.howKnown : undefined;
    const photo = e.kind === "report" && !!e.photo;
    // a details copy (same device, same status) keeps the grading of the report it adds to
    const sameWord = prev && prev.status === status && e.kind === "report" && !!e.detailsFor;
    byDevice.set(e.deviceId, {
      status,
      ts: e.ts,
      firstHand: known === "seen" || photo || (sameWord ? prev.firstHand : false),
      secondHand: known === "told" || known === "unsure" || (sameWord && !known && !photo ? prev.secondHand : false),
    });
  }

  const out: Record<NodeId, Corroboration> = {};
  for (const n of scenario.nodes) {
    const byDevice = words.get(n.id);
    if (!byDevice || byDevice.size === 0) {
      out[n.id] = { level: "none", agree: [], disagree: [], firstHand: 0 };
      continue;
    }
    // the current status is the latest word from anyone (same rule as deriveState)
    let latest: Word | undefined;
    for (const w of byDevice.values()) if (!latest || w.ts >= latest.ts) latest = w;
    const status = latest!.status;
    const agree: DeviceId[] = [];
    const disagree: Corroboration["disagree"] = [];
    let firstHand = 0;
    let secondHandOnly = true;
    for (const [dev, w] of byDevice) {
      if (w.status === status) {
        agree.push(dev);
        if (w.firstHand) firstHand++;
        if (!w.secondHand) secondHandOnly = false;
      } else disagree.push({ deviceId: dev, status: w.status });
    }
    let level: CorroborationLevel;
    if (disagree.length) level = "disputed";
    else if (agree.length >= 2) level = "confirmed";
    else if (secondHandOnly) level = "unverified";
    else level = "single";
    out[n.id] = { level, status, agree: agree.sort(), disagree, firstHand };
  }
  return out;
}
