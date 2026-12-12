import type { NodeState, Prediction, Sector } from "@domino/engine";
import { STALE_THRESHOLD } from "@domino/engine";

/** "about 3 hours" style, for sentences a lay user reads. Never 1:59:03. */
export function fmtAbout(minutes: number): string {
  if (minutes < 1) return "now";
  if (minutes < 55) {
    const m = Math.max(5, Math.round(minutes / 5) * 5);
    return `about ${m} minutes`;
  }
  const h = Math.round(minutes / 60);
  return `about ${h} hour${h === 1 ? "" : "s"}`;
}

export function fmtAgo(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  return `${Math.floor(m / 60)}h ago`;
}

export type Tone = "ok" | "warn" | "bad" | "unknown";

export const STATUS_WORD = { working: "OK", struggling: "Problems", failed: "Not working" } as const;

export interface Plain {
  tone: Tone;
  /** Short status pill: OK / On backup / Problems / Not working / Not sure */
  word: string;
  /** Second line under the name, saying why. */
  detail?: string;
  urgent?: boolean;
  stale: boolean;
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** What a lay user sees for one service. Plain words only; green means genuinely fine. */
export function plainStatus(state: NodeState, p: Prediction, now: number, nameOf: (id: string) => string = (id) => id, bufferLabel?: string): Plain {
  const stale = state.reportedAt !== undefined && state.confidence < STALE_THRESHOLD;
  const ago = state.reportedAt !== undefined ? `Reported ${fmtAgo(now - state.reportedAt)}` : undefined;
  if (stale) return { tone: "unknown", word: "Not sure", detail: "Old report, please check", stale };
  if (p.status === "failed") {
    if (state.status === "failed") return { tone: "bad", word: "Not working", detail: withNote(ago, state.note), stale };
    return { tone: "bad", word: "Not working", detail: `No supply from ${nameOf(p.cause[0])}`, stale };
  }
  if (p.status === "unknown") return { tone: "unknown", word: "Not known", stale };
  if (p.failAt !== undefined && p.minutesLeft !== undefined) {
    return {
      tone: "warn",
      word: "On backup",
      detail: `${cap(bufferLabel ?? "backup")} · ${fmtAbout(p.minutesLeft).replace("about ", "")} left`,
      urgent: p.minutesLeft <= 120,
      stale,
    };
  }
  if (state.status === "struggling") return { tone: "warn", word: "Problems", detail: withNote(ago, state.note), stale };
  return { tone: "ok", word: "OK", detail: ago, stale };
}

function withNote(a: string | undefined, note?: string) {
  return [note, a].filter(Boolean).join(" · ") || undefined;
}

/** Three fixed columns of groups, so everything fits on one landscape screen. */
export const COLUMNS: string[][] = [
  ["Power", "Water"],
  ["Health & care", "Phones"],
  ["Roads & fuel", "Council"],
];

/** Plain group headings for the home screen, in display order. */
export const GROUPS: { title: string; sectors: Sector[] }[] = [
  { title: "Power", sectors: ["power"] },
  { title: "Water", sectors: ["water"] },
  { title: "Health & care", sectors: ["health"] },
  { title: "Phones", sectors: ["telecoms"] },
  { title: "Roads & fuel", sectors: ["transport", "fuel"] },
  { title: "Council", sectors: ["gov"] },
];
