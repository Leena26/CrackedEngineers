import { useEffect, useMemo, useRef, useState } from "react";
import { corroborate } from "@domino/engine";
import { corroLabel, silentFor } from "./Panels";
import cytoscape, { type Core } from "cytoscape";
import type { NodeId } from "@domino/engine";
import type { DominoView } from "../data/useDominoState";
import type { Lens } from "../App";
import { ago, countdown, nameOf } from "../format";
import { buildReports, detailLines, GRADE, latestReport, reachedText } from "../data/reports";

// Same palette as the tablet app: olive / ochre / signal red / grey.
export const STATUS_COLOR: Record<string, string> = {
  working: "#4d6b2a",
  struggling: "#a8640f",
  failed: "#b3261e",
  unknown: "#7a7466",
};
const INK = "#1c2a44";
const PAPER = "#fbf6ea";

interface Props {
  view: DominoView;
  lens: Lens;
  selected: NodeId | null;
  onSelect: (id: NodeId | null) => void;
  /** What-if mode: these nodes are hypothetically broken (predictions in `view` are already what-if). */
  broken?: NodeId[];
}

// Amber/black diagonal stripes for "broken in what-if" (plan: hatched amber).
const HATCH = "data:image/svg+xml;utf8," + encodeURIComponent(
  `<svg xmlns='http://www.w3.org/2000/svg' width='16' height='16'><rect width='16' height='16' fill='#a8640f'/>` +
  `<path d='M-4 4 L4 -4 M0 16 L16 0 M12 20 L20 12' stroke='#1c2a44' stroke-width='4'/></svg>`);

interface Hover { id: NodeId; x: number; y: number }

// Scenario positions are 0..1000 square; the box is wide, so stretch x to use the space.
const SCALE_X = 1.45;
const SCALE_Y = 1;

export function Graph({ view, lens, selected, onSelect, broken = [] }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<Hover | null>(null);
  const cy = useRef<Core | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // Build once per scenario: fixed positions, no auto-layout (plan.md fallback is the default).
  useEffect(() => {
    if (!box.current) return;
    const { scenario } = view;
    const elements: cytoscape.ElementDefinition[] = [];
    for (const n of scenario.nodes) {
      elements.push({
        group: "nodes",
        // Defaults so the style never sees undefined data before the first restyle (that race blanked the map).
        data: { id: n.id, label: n.name, text: n.name, size: 50, color: STATUS_COLOR.unknown, opacity: 1 },
        position: { x: n.position.x * SCALE_X, y: n.position.y * SCALE_Y },
      });
      n.dependsOn.forEach((g, gi) =>
        g.anyOf.forEach((src) =>
          elements.push({
            group: "edges",
            // Arrow points the way failure travels: supplier -> dependent.
            data: { id: `${src}->${n.id}#${gi}`, source: src, target: n.id, or: g.anyOf.length > 1 },
          }),
        ),
      );
    }

    const c = cytoscape({
      container: box.current,
      elements,
      layout: { name: "preset", padding: 40 },
      autoungrabify: true,
      userZoomingEnabled: false,
      userPanningEnabled: false,
      boxSelectionEnabled: false,
      style: [
        {
          selector: "node",
          style: {
            "background-color": "data(color)",
            "border-width": 2.5,
            "border-color": INK,
            width: "data(size)",
            height: "data(size)",
            label: "data(text)",
            color: INK,
            "font-family": "Oswald, sans-serif",
            "font-weight": 500,
            "font-size": 26,
            "text-wrap": "wrap",
            "text-valign": "bottom",
            "text-margin-y": 7,
            "text-outline-color": PAPER,
            "text-outline-width": 3,
            opacity: "data(opacity)" as unknown as number,
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "#8f8a7a",
            "target-arrow-color": "#8f8a7a",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            "arrow-scale": 1.1,
          },
        },
        { selector: "edge[?or]", style: { "line-style": "dashed" } },
        { selector: "edge.hot", style: { "line-color": "#b3261e", "target-arrow-color": "#b3261e", width: 4.5 } },
        { selector: "node.dim", style: { opacity: 0.25 } },
        { selector: "edge.dim", style: { opacity: 0.15 } },
        { selector: "node.sel", style: { "border-color": INK, "border-width": 5 } },
        // Prediction that only holds in what-if / from silence: dashed outline = lower confidence.
        { selector: "node.inferred", style: { "border-style": "dashed", "border-color": INK, "border-width": 3.5 } },
        { selector: "node.broken", style: {
            "background-image": HATCH, "background-fit": "cover", "border-color": INK, "border-width": 3 } },
        // Old report (confidence < 0.4): faded and dotted.
        { selector: "node.stale", style: { "border-style": "dotted", "border-color": "#7a7466", "border-width": 3 } },
      ],
    });
    c.on("tap", "node", (e) => onSelectRef.current(e.target.id()));
    c.on("mouseover", "node", (e) => {
      const p = e.target.renderedPosition();
      setHover({ id: e.target.id(), x: p.x, y: p.y });
    });
    c.on("mouseout", "node", () => setHover(null));
    c.on("tap", (e) => { if (e.target === c) onSelectRef.current(null); });
    cy.current = c;
    // Refit whenever the box changes size (first layout pass, window resize, panel changes).
    const el = box.current;
    const refit = () => {
      if (c.destroyed()) return; // late timer / fonts.ready after unmount
      if (!el.clientWidth || !el.clientHeight) return; // not laid out yet: the observer will call again
      c.resize();
      c.fit(undefined, 50);
    };
    const ro = new ResizeObserver(refit);
    ro.observe(el);
    // Belt and braces for slow first layouts and late web fonts.
    const raf = requestAnimationFrame(refit);
    const late = setTimeout(refit, 400);
    document.fonts?.ready.then(refit);
    return () => { cancelAnimationFrame(raf); clearTimeout(late); ro.disconnect(); c.destroy(); };
  }, [view.scenario]);

  // Restyle on every data/lens change (cheap: 13 nodes).
  useEffect(() => {
    const c = cy.current;
    if (!c) return;
    const { scenario, predictions, state, spof, restoration, now } = view;
    const spofMax = Math.max(1, ...spof.map((s) => s.dependentCriticalCount));
    const restoreRank = new Map(restoration.map((r, i) => [r.nodeId, i]));
    const silentNodes = silentAreaNodes(view);

    // Which nodes/edges to light up for the current lens + selection.
    let focus: Set<NodeId> | null = null;
    const hotEdges = new Set<string>();
    if (selected && lens === "cascade") {
      const chain = predictions[selected]?.cause ?? [];
      focus = new Set([...chain, selected]);
      for (let i = 0; i < chain.length - 1; i++) hotEdges.add(`${chain[i]}->${chain[i + 1]}`);
    } else if (selected && lens === "risk") {
      const s = spof.find((x) => x.nodeId === selected);
      focus = new Set([selected, ...(s?.dependents ?? [])]);
    } else if (selected && lens === "restore") {
      const r = restoration.find((x) => x.nodeId === selected);
      focus = new Set([selected, ...(r?.saves ?? [])]);
    }

    c.batch(() => {
      for (const n of scenario.nodes) {
        const el = c.getElementById(n.id);
        const p = predictions[n.id];
        const conf = state[n.id]?.confidence ?? 1;
        let size = 50;
        let label = n.name;
        const stale = conf < 0.4;

        if (lens === "risk") {
          const s = spof.find((x) => x.nodeId === n.id);
          const k = (s?.dependentCriticalCount ?? 0) / spofMax;
          size = 36 + k * 60;
          if (s && s.dependentCriticalCount > 0) label += `\n▲ ${s.dependentCriticalCount} rely on this`;
        } else if (lens === "restore" && restoreRank.has(n.id)) {
          label += `\nFIX #${restoreRank.get(n.id)! + 1}`;
        } else if (p?.failAt && p.status !== "failed") {
          label += `\n${countdown(p.failAt - now)}`;
        } else if (p?.status === "failed") {
          label += broken.includes(n.id) ? "\nBROKEN (what-if)" : "\nFAILED";
        }
        if (stale) label += "\nold report";
        const silent = silentNodes.has(n.id);
        if (silent) label += "\n? NO CONTACT";

        el.data({
          text: label,
          size,
          color: silent ? STATUS_COLOR.unknown : STATUS_COLOR[p?.status ?? "unknown"],
          // Graded fade with report age (Gate 3: a 45-min-old report must visibly fade, even though
          // the "old report" label only appears below 40%). 1.0 -> fully solid, 0.2 floor -> 0.35.
          opacity: state[n.id]?.reportedAt !== undefined ? 0.35 + 0.65 * Math.max(0, (conf - 0.2) / 0.8) : 1,
        });
        el.toggleClass("stale", stale && !broken.includes(n.id));
        el.toggleClass("inferred", (!!p?.inferred || silent) && !broken.includes(n.id));
        el.toggleClass("broken", broken.includes(n.id));
        el.toggleClass("dim", !!focus && !focus.has(n.id));
        el.toggleClass("sel", n.id === selected);
      }
      c.edges().forEach((e) => {
        const key = `${e.data("source")}->${e.data("target")}`;
        e.toggleClass("hot", hotEdges.has(key));
        e.toggleClass("dim", !!focus && !(focus.has(e.data("source")) && focus.has(e.data("target"))));
      });
    });
  }, [view, lens, selected, broken]);

  const deviceNames = useMemo(() => {
    const m = new Map<string, string>();
    for (const e of view.events) if (e.kind === "heartbeat") m.set(e.deviceId, e.deviceName);
    return m;
  }, [view.events]);

  return (
    <div className="graph-wrap">
      <div ref={box} className="graph" />
      {hover && <HoverCard view={view} id={hover.id} x={hover.x} y={hover.y} deviceNames={deviceNames} broken={broken} />}
    </div>
  );
}

/** Who reported it, when, and how much to trust it (plan.md Phase 3). */
function HoverCard({ view, id, x, y, deviceNames, broken }: {
  view: DominoView; id: NodeId; x: number; y: number; deviceNames: Map<string, string>; broken: NodeId[];
}) {
  const node = view.scenario.nodes.find((n) => n.id === id);
  const s = view.state[id];
  const p = view.predictions[id];
  if (!node) return null;
  const pct = Math.round((s?.confidence ?? 1) * 100);
  const r = latestReport(buildReports(view.events), id);
  const g = r?.details?.howKnown ? GRADE[r.details.howKnown] : undefined;
  const quiet = view.silence.find((x) => x.area.includes(id));
  return (
    <div className="hover-card" style={{ left: x + 18, top: y - 10 }}>
      <b>{node.name}</b>
      {broken.includes(id) && <div className="tag">broken in what-if</div>}
      {s?.reportedAt ? (
        <>
          <div>Reported <b>{s.status}</b>{s.backupRunning ? " (on backup)" : ""}</div>
          <div>by {deviceNames.get(s.byDevice ?? "") ?? s.byDevice} · {ago(view.now - s.reportedAt)}</div>
          {g && <div><span className={`grade ${g.cls}`}>{g.label}</span></div>}
          {s.note && <div>“{s.note}”</div>}
          {detailLines(r?.details).map((l) => <div key={l} className="detail">{l}</div>)}
          {r && (() => { const t = reachedText(r.id, view.events, view.now); return t ? <div className="detail">✓ {t}</div> : null; })()}
          {r?.photo && <img className="hover-photo" src={r.photo} alt="Photo from the field" />}
          <div className={pct < 40 ? "warn" : ""}>Confidence {pct}%{pct < 40 ? " · old report, check again" : ""}</div>
        </>
      ) : (
        <div className="muted">No report yet (assumed working)</div>
      )}
      {p?.failAt !== undefined && p.status !== "failed" && (
        <div>Fails in <b>{countdown(p.failAt - view.now)}</b>{p.cause.length > 1 ? ` via ${nameOf(view.scenario, p.cause[0])}` : ""}</div>
      )}
      {p?.inferred && <div className="tag">inferred</div>}
      {quiet && <div className="warn">No contact from {quiet.deviceName.split(",")[0]} for {silentFor(quiet.silentForMs)} · possibly failed (inference)</div>}
      {(() => {
        const l = corroLabel(corroborate(view.scenario, view.events)[id], (d) => deviceNames.get(d) ?? d);
        return <div className={l.cls === "muted" ? "muted" : l.cls === "ok" ? "" : "warn"}>{l.text}</div>;
      })()}
      {node.bufferLabel && <div className="muted">Backup: {node.bufferLabel}, {Math.round(node.bufferMinutes / 6) / 10} h</div>}
    </div>
  );
}

/** Silence as Signal: services in a quiet device's area, unless someone reported on them after it went quiet. */
export function silentAreaNodes(view: DominoView): Set<NodeId> {
  const out = new Set<NodeId>();
  for (const q of view.silence)
    for (const id of q.area) {
      const at = view.state[id]?.reportedAt;
      if (at === undefined || at <= q.lastSeen) out.add(id);
    }
  return out;
}
