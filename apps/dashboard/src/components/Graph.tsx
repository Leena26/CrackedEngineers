import { useEffect, useRef } from "react";
import cytoscape, { type Core } from "cytoscape";
import type { NodeId } from "@domino/engine";
import type { DominoView } from "../data/useDominoState";
import type { Lens } from "../App";
import { countdown } from "../format";

export const STATUS_COLOR: Record<string, string> = {
  working: "#39ff8a",
  struggling: "#ffb000",
  failed: "#ff3b3b",
  unknown: "#7a8a80",
};

interface Props {
  view: DominoView;
  lens: Lens;
  selected: NodeId | null;
  onSelect: (id: NodeId | null) => void;
}

// Scenario positions are 0..1000 square; the box is wide, so stretch x to use the space.
const SCALE_X = 1.8;
const SCALE_Y = 1;

export function Graph({ view, lens, selected, onSelect }: Props) {
  const box = useRef<HTMLDivElement>(null);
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
        data: { id: n.id, label: n.name },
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
            "border-width": 2,
            "border-color": "#0b120e",
            width: "data(size)",
            height: "data(size)",
            label: "data(text)",
            color: "#d8ffe6",
            "font-family": "IBM Plex Mono, Consolas, monospace",
            "font-size": 17,
            "text-wrap": "wrap",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-outline-color": "#050806",
            "text-outline-width": 3,
            opacity: "data(opacity)" as unknown as number,
          },
        },
        {
          selector: "edge",
          style: {
            width: 2,
            "line-color": "#2c4a38",
            "target-arrow-color": "#2c4a38",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            "arrow-scale": 1.1,
          },
        },
        { selector: "edge[?or]", style: { "line-style": "dashed" } },
        { selector: "edge.hot", style: { "line-color": "#ffb000", "target-arrow-color": "#ffb000", width: 4 } },
        { selector: "node.dim", style: { opacity: 0.25 } },
        { selector: "edge.dim", style: { opacity: 0.15 } },
        { selector: "node.sel", style: { "border-color": "#ffffff", "border-width": 4 } },
      ],
    });
    c.on("tap", "node", (e) => onSelectRef.current(e.target.id()));
    c.on("tap", (e) => { if (e.target === c) onSelectRef.current(null); });
    cy.current = c;
    // Refit whenever the box changes size (first layout pass, window resize, panel changes).
    const refit = () => { c.resize(); c.fit(undefined, 60); };
    const ro = new ResizeObserver(refit);
    ro.observe(box.current);
    const raf = requestAnimationFrame(refit); // belt and braces: a slow first layout once left it blank
    return () => { cancelAnimationFrame(raf); ro.disconnect(); c.destroy(); };
  }, [view.scenario]);

  // Restyle on every data/lens change (cheap: 13 nodes).
  useEffect(() => {
    const c = cy.current;
    if (!c) return;
    const { scenario, predictions, state, spof, restoration, now } = view;
    const spofMax = Math.max(1, ...spof.map((s) => s.dependentCriticalCount));
    const restoreRank = new Map(restoration.map((r, i) => [r.nodeId, i]));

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
        let size = 40;
        let label = n.name;

        if (lens === "risk") {
          const s = spof.find((x) => x.nodeId === n.id);
          const k = (s?.dependentCriticalCount ?? 0) / spofMax;
          size = 30 + k * 50;
          if (s && s.dependentCriticalCount > 0) label += `\n▲ ${s.dependentCriticalCount} rely on this`;
        } else if (lens === "restore" && restoreRank.has(n.id)) {
          label += `\nFIX #${restoreRank.get(n.id)! + 1}`;
        } else if (p?.failAt && p.status !== "failed") {
          label += `\n${countdown(p.failAt - now)}`;
        } else if (p?.status === "failed") {
          label += "\nFAILED";
        }

        el.data({
          text: label,
          size,
          color: STATUS_COLOR[p?.status ?? "unknown"],
          opacity: conf < 0.4 ? 0.45 : 1, // "old report" fade
        });
        el.toggleClass("dim", !!focus && !focus.has(n.id));
        el.toggleClass("sel", n.id === selected);
      }
      c.edges().forEach((e) => {
        const key = `${e.data("source")}->${e.data("target")}`;
        e.toggleClass("hot", hotEdges.has(key));
        e.toggleClass("dim", !!focus && !(focus.has(e.data("source")) && focus.has(e.data("target"))));
      });
    });
  }, [view, lens, selected]);

  return <div ref={box} className="graph" />;
}
