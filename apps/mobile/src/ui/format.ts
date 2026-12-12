import type { NodeState, Prediction } from "@domino/engine";
import { STALE_THRESHOLD } from "@domino/engine";

export function fmtDuration(minutes: number): string {
  if (minutes < 1) return "under a minute";
  if (minutes < 60) return `${Math.round(minutes)} min`;
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** "about 3 hours" style, for sentences. */
export function fmtAbout(minutes: number): string {
  if (minutes < 1) return "now";
  if (minutes < 60) return `about ${Math.round(minutes)} minutes`;
  const h = Math.round(minutes / 60);
  return `about ${h} hour${h === 1 ? "" : "s"}`;
}

export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
}

export function fmtCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${h}:${pad(m)}:${pad(s)}`;
}

export type Tone = "green" | "amber" | "red" | "grey";

/** What colour and word a tile shows. Plain words only. */
export function describe(state: NodeState, p: Prediction): { tone: Tone; word: string; stale: boolean } {
  const stale = state.reportedAt !== undefined && state.confidence < STALE_THRESHOLD;
  if (p.status === "failed") return { tone: "red", word: "Failed", stale };
  if (p.status === "unknown") return { tone: "grey", word: "Unknown", stale };
  if (p.failAt !== undefined) return { tone: "amber", word: "At risk", stale };
  if (state.status === "struggling") return { tone: "amber", word: "Struggling", stale };
  return { tone: "green", word: "Working", stale };
}

/** Very short, fits inside a map circle: "30m", "4h", "15h". */
export function fmtShort(minutes: number): string {
  if (minutes < 60) return `${Math.max(1, Math.round(minutes))}m`;
  return `${Math.round(minutes / 60)}h`;
}
