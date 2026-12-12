// Field reports as the control room reads them: follow-up "details" events folded into the report
// they belong to (same logic as buildLog in apps/mobile/src/ui/reports.tsx).
import {
  activeEvents, CONTROL_ROOM, knownDevices, receivedBy, versionVector,
  type DominoEvent, type HowKnown, type NodeId, type ReportDetails,
} from "@domino/engine";

export interface ReportEntry {
  id: string;
  kind: "report" | "restored";
  nodeId: NodeId;
  deviceId: string;
  ts: number;
  status?: string;
  backupRunning?: boolean;
  note?: string;
  details?: ReportDetails;
  photo?: string;
}

/** Oldest first. */
export function buildReports(events: readonly DominoEvent[]): ReportEntry[] {
  const byId = new Map<string, ReportEntry>();
  const out: ReportEntry[] = [];
  const sorted = [...activeEvents(events)].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
  for (const e of sorted) {
    if (e.kind !== "report" && e.kind !== "restored") continue;
    if (e.kind === "report" && e.detailsFor && byId.has(e.detailsFor)) {
      const t = byId.get(e.detailsFor)!;
      t.details = { ...t.details, ...e.details };
      t.photo = e.photo ?? t.photo;
      t.note = e.note ?? t.note;
      continue;
    }
    const entry: ReportEntry = e.kind === "report"
      ? { id: e.id, kind: "report", nodeId: e.nodeId, deviceId: e.deviceId, ts: e.ts, status: e.status,
          backupRunning: e.backupRunning, note: e.note, details: e.details, photo: e.photo }
      : { id: e.id, kind: "restored", nodeId: e.nodeId, deviceId: e.deviceId, ts: e.ts };
    byId.set(e.id, entry);
    out.push(entry);
  }
  return out;
}

/** The newest report about one service (with its folded-in details). */
export function latestReport(reports: ReportEntry[], nodeId: NodeId): ReportEntry | undefined {
  for (let i = reports.length - 1; i >= 0; i--) if (reports[i].nodeId === nodeId) return reports[i];
  return undefined;
}

/** Source grading: how reliable is the source (Intelligence Evolved, Processing). */
export const GRADE: Record<HowKnown, { label: string; cls: string }> = {
  seen: { label: "Seen first-hand", cls: "g-seen" },
  told: { label: "Second-hand", cls: "g-told" },
  unsure: { label: "Unconfirmed", cls: "g-unsure" },
};

const PEOPLE: Record<string, string> = { none: "nobody", few: "a few people", many: "many people", lots: "lots of people" };
const YNU: Record<string, string> = { yes: "yes", no: "no", unsure: "not sure" };

/** Plain-English detail lines for a report (METHANE-style). */
export function detailLines(d?: ReportDetails): string[] {
  if (!d) return [];
  const out: string[] = [];
  if (d.hazards?.length) out.push(`Hazards: ${d.hazards.join(", ")}`);
  if (d.peopleAffected) out.push(`People affected: ${PEOPLE[d.peopleAffected] ?? d.peopleAffected}`);
  if (d.injuries) out.push(`Anyone hurt: ${YNU[d.injuries]}`);
  if (d.access) out.push(`Vehicle access: ${YNU[d.access]}`);
  if (d.location) out.push(`GPS ${d.location.lat.toFixed(4)}, ${d.location.lng.toFixed(4)}${d.location.accuracyM ? ` (±${Math.round(d.location.accuracyM)} m)` : ""}`);
  return out;
}

/** True when the simulator's --replay is feeding the log: it labels devices "(REPLAY)" and notes "REPLAY". */
export function isReplay(events: readonly DominoEvent[]): boolean {
  return activeEvents(events).some((e) =>
    (e.kind === "heartbeat" && e.deviceName.includes("(REPLAY)")) ||
    (e.kind === "report" && !!e.note?.startsWith("REPLAY")));
}

/**
 * Delivery receipt as the control room sees it: "Reached 2 of 3 devices".
 * The control room has everything in its log; other devices from their heartbeats' `seen`.
 */
export function reachedText(eventId: string, events: readonly DominoEvent[], now: number): string | null {
  const e = events.find((x) => x.id === eventId);
  if (!e) return null;
  const got = new Set(receivedBy(e, events, { [CONTROL_ROOM]: versionVector(events) }));
  const all = new Set([...got, ...knownDevices(events, now, { includeControlRoom: true })]);
  all.delete(e.deviceId);
  if (!all.size) return null;
  return `Reached ${[...all].filter((d) => got.has(d)).length} of ${all.size} device${all.size === 1 ? "" : "s"}`;
}
