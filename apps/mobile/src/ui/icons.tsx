import type { Sector } from "@domino/engine";

/** Simple line icons, one per kind of service. Same stroke style everywhere. */
const PATHS: Record<Sector, string> = {
  power: "M13 2 4 14h7l-1 8 9-12h-7l1-8z",
  water: "M12 3s-6 7-6 11a6 6 0 0 0 12 0c0-4-6-11-6-11z",
  health: "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z",
  telecoms: "M12 10v11M8 21h8M8.5 6.5a5 5 0 0 1 7 0M5.6 3.6a9 9 0 0 1 12.8 0M12 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  transport: "M5 17h14M6 17l1.5-6h9L18 17M7 20v-3M17 20v-3M8 11l1-4h6l1 4",
  fuel: "M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M4 10h10M14 8l3 2v7a1.5 1.5 0 0 0 3 0V9l-3-3",
  gov: "M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M3 10l9-6 9 6",
};

export function SectorIcon({ sector, size = 24 }: { sector: Sector; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[sector]} />
    </svg>
  );
}

export function StatusGlyph({ tone, size = 18 }: { tone: "ok" | "warn" | "bad" | "unknown"; size?: number }) {
  const d = tone === "ok" ? "M5 12.5l4.5 4.5L19 7.5" : tone === "bad" ? "M6 6l12 12M18 6 6 18" : tone === "warn" ? "M12 6v8M12 18h.01" : "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 18h.01";
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={d} />
    </svg>
  );
}
