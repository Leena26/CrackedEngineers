// SITREP: the current picture as a short plain-English situation report.
// Pure, and built only from existing analysis, so every device produces the same text from the same log.
import { computeCascade, restorationPlan, singlePointsOfFailure } from "./cascade";
import { checkRequests, corroborate } from "./intel";
import { CONTROL_ROOM } from "./receipts";
import { inferSilence } from "./silence";
import { activeEvents, deriveState, downstreamOf } from "./state";
import { mergeEvents } from "./sync";
import type { DeviceId, DominoEvent, NodeId, Scenario } from "./types";

export interface SitrepLine { label: string; text: string }
export interface Sitrep { title: string; lines: SitrepLine[]; text: string }

const pad = (n: number) => String(n).padStart(2, "0");
const localClock = (ts: number) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };

/** Rounded, plain times: "~5 min", "~40 min", "~2 h". */
export function roughTime(ms: number): string {
  const min = ms / 60_000;
  if (min < 1) return "now";
  const m = min < 5 ? Math.ceil(min) : Math.round(min / 5) * 5;
  if (m < 60) return `~${m} min`;
  return `~${Math.round(min / 60)} h`;
}

const SAYS: Record<string, string> = { working: "OK", struggling: "problems", failed: "not working" };
const ago = (ms: number) => (ms < 60_000 ? `${Math.max(0, Math.round(ms / 1000))} s ago` : `${Math.round(ms / 60_000)} min ago`);

export function buildSitrep(
  scenario: Scenario,
  events: readonly DominoEvent[],
  now: number,
  opts: { place?: string; exercise?: boolean; silenceMs?: number; clock?: (ts: number) => string } = {},
): Sitrep {
  const log = mergeEvents(events, []); // canonical order: same answer whatever order events arrived in
  const clock = opts.clock ?? localClock;
  const place = (opts.place ?? scenario.name.replace(/\s*\(.*\)\s*/, "")).toUpperCase();
  const title = `SITREP ${clock(now)} · DOMINO · ${place}${opts.exercise === false ? "" : " (EXERCISE)"}`;

  const names = new Map<DeviceId, string>([[CONTROL_ROOM, "Control room"]]);
  for (const e of log) if (e.kind === "heartbeat" && e.deviceId !== CONTROL_ROOM) names.set(e.deviceId, e.deviceName.split(",")[0].trim());
  const who = (d: DeviceId) => names.get(d) ?? d;
  const nodeName = new Map(scenario.nodes.map((n) => [n.id, n.name]));
  const nm = (id: NodeId) => nodeName.get(id) ?? id;
  const critical = new Map(scenario.nodes.map((n) => [n.id, n.critical]));

  const state = deriveState(scenario, log, now);
  const preds = computeCascade(scenario, state, now);
  const corro = corroborate(scenario, log);
  const checks = checkRequests(log);
  const openCheck = new Set(checks.filter((c) => !c.answer).map((c) => c.request.nodeId));
  const lines: SitrepLine[] = [];

  // DOWN: root causes first (most knock-on effects), then scenario order
  const reach = (id: NodeId) => downstreamOf(scenario, id).size;
  const down = scenario.nodes.filter((n) => preds[n.id]?.status === "failed").map((n) => n.id)
    .sort((a, b) => reach(b) - reach(a));
  const next = scenario.nodes.filter((n) => preds[n.id]?.status !== "failed" && preds[n.id]?.failAt !== undefined).map((n) => n.id)
    .sort((a, b) => preds[a].failAt! - preds[b].failAt! || Number(critical.get(b)) - Number(critical.get(a)) || a.localeCompare(b))
    .slice(0, 3);

  if (!down.length && !next.length) {
    lines.push({ label: "", text: "ALL SERVICES OK. NOTHING EXPECTED TO FAIL." });
  } else {
    if (down.length) {
      const tag = (id: NodeId) => {
        const c = corro[id];
        const bits: string[] = [];
        if (state[id]?.status !== "failed") bits.push("predicted");
        else {
          if (c?.firstHand) bits.push("first-hand");
          if (c?.level === "confirmed") bits.push(`confirmed by ${c.agree.length}`);
        }
        return bits.length ? `${nm(id)} (${bits.join(", ")})` : nm(id);
      };
      lines.push({ label: `DOWN (${down.length})`, text: `${down.map(tag).join(", ")}.` });
    }
    if (next.length) lines.push({ label: "NEXT TO FAIL", text: `${next.map((id) => `${nm(id)} ${roughTime(preds[id].failAt! - now)}`).join(" · ")}.` });
    const fix = restorationPlan(scenario, state, now)[0];
    if (fix && fix.servicesSaved > 0)
      lines.push({ label: "FIX FIRST", text: `${nm(fix.nodeId)} (saves ${fix.servicesSaved} service${fix.servicesSaved === 1 ? "" : "s"}).` });
    const weak = singlePointsOfFailure(scenario)[0];
    if (weak && weak.dependentCriticalCount > 0)
      lines.push({ label: "WEAK SPOT", text: `${weak.dependentCriticalCount} critical services rely on ${nm(weak.nodeId)}.` });
  }

  const unverified = scenario.nodes.filter((n) => corro[n.id]?.level === "unverified").map((n) => n.id);
  if (unverified.length)
    lines.push({ label: "UNVERIFIED", text: `${unverified.map((id) => `${nm(id)}, one second-hand report.${openCheck.has(id) ? " Check requested." : ""}`).join(" ")}` });

  const disputed = scenario.nodes.filter((n) => corro[n.id]?.level === "disputed").map((n) => n.id);
  if (disputed.length)
    lines.push({ label: "DISPUTED", text: `${disputed.map((id) => `${nm(id)}: ${corro[id].disagree.map((d) => `${who(d.deviceId)} says ${SAYS[d.status]}`).join(", ")}`).join("; ")}.` });

  const open = checks.filter((c) => !c.answer).sort((a, b) => a.request.ts - b.request.ts || a.request.id.localeCompare(b.request.id));
  if (open.length)
    lines.push({ label: "OPEN CHECKS", text: `${open.map((c) => `${nm(c.request.nodeId)} (asked by ${who(c.request.deviceId)}, ${ago(now - c.request.ts)})`).join(", ")}.` });

  const silent = inferSilence(scenario, log, now, { thresholdMs: opts.silenceMs ?? 3 * 60_000 })
    .sort((a, b) => b.silentForMs - a.silentForMs || a.deviceId.localeCompare(b.deviceId));
  if (silent.length)
    lines.push({ label: "SILENT", text: `${silent.map((s) => `${who(s.deviceId)}, no contact for ${Math.max(1, Math.round(s.silentForMs / 60_000))} min`).join("; ")}.` });

  // SOURCES: original reports (a details follow-up is part of its report), devices, first-hand
  const reports = activeEvents(log).filter((e) => e.kind === "restored" || (e.kind === "report" && !e.detailsFor));
  if (reports.length) {
    const firstHand = new Set<string>();
    for (const e of activeEvents(log))
      if (e.kind === "report" && (e.details?.howKnown === "seen" || e.photo)) firstHand.add(e.detailsFor ?? e.id);
    const devices = new Set(reports.map((e) => e.deviceId)).size;
    lines.push({ label: "SOURCES", text: `${reports.length} report${reports.length === 1 ? "" : "s"} from ${devices} device${devices === 1 ? "" : "s"} · ${firstHand.size} first-hand.` });
  }

  const text = [title, ...lines.map((l) => (l.label ? `${l.label}: ${l.text}` : l.text))].join("\n");
  return { title, lines, text };
}
