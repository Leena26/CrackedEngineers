import { useEffect, useRef, useState } from "react";
import type { NodeId, Prediction } from "@domino/engine";
import type { DominoView } from "../data/useDominoState";
import type { Lens } from "../App";
import { ago, clock, countdown, nameOf } from "../format";
import { STATUS_COLOR } from "./Graph";

type P = { view: DominoView };

/** Four-Minute Warning: everything predicted to fail, soonest first. */
export function WarningBoard({ view }: P) {
  const { scenario, predictions, now } = view;
  const rows = scenario.nodes
    .map((n) => ({ n, p: predictions[n.id] }))
    .filter(({ p }) => p?.failAt !== undefined)
    .sort((a, b) => a.p.failAt! - b.p.failAt!);
  return (
    <section className="panel">
      <h2>Four-Minute Warning</h2>
      {rows.length === 0 && <p className="muted">All services holding. No failures predicted.</p>}
      <ul className="rows">
        {rows.map(({ n, p }) => {
          const left = p.failAt! - now;
          return (
            <li key={n.id} className={left <= 0 ? "failed" : left < 60 * 60_000 ? "soon" : ""}>
              <span className="dot" style={{ background: STATUS_COLOR[p.status] }} />
              <span className="name">{n.name}</span>
              <span className="time">{left <= 0 ? "FAILED" : countdown(left)}</span>
              {left > 0 && n.bufferLabel && <span className="sub">on {n.bufferLabel}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Cascade lens: explain WHY the selected service fails. */
export function CascadePanel({ view, selected }: P & { selected: NodeId | null }) {
  const { scenario, predictions, now } = view;
  if (!selected) return <section className="panel"><h2>Why does it fail?</h2><p className="muted">Click a service on the map.</p></section>;
  const p = predictions[selected];
  const chain = p?.cause ?? [];
  return (
    <section className="panel">
      <h2>Why: {nameOf(scenario, selected)}</h2>
      {!p?.failAt ? (
        <p className="muted">Not predicted to fail.</p>
      ) : (
        <>
          <p className="big">
            {p.status === "failed" ? "Failed" : `Fails in ${countdown(p.failAt - now)}`}
            {p.inferred && <span className="tag">inferred</span>}
          </p>
          <ol className="chain">
            {chain.map((id, i) => {
              const node = scenario.nodes.find((n) => n.id === id);
              return (
                <li key={id}>
                  <b>{nameOf(scenario, id)}</b>
                  {i === 0 ? " failed" : node?.bufferMinutes
                    ? ` loses supply, runs ${Math.round(node.bufferMinutes / 60 * 10) / 10} h on ${node.bufferLabel ?? "backup"}`
                    : " loses supply, no backup"}
                </li>
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}

/** Risk lens: single points of failure, ranked. */
export function RiskPanel({ view, selected, onSelect }: P & { selected: NodeId | null; onSelect: (id: NodeId) => void }) {
  const { scenario, spof } = view;
  return (
    <section className="panel">
      <h2>Single Points of Failure</h2>
      <ul className="rows">
        {spof.filter((s) => s.dependents.length > 0).map((s, i) => (
          <li key={s.nodeId} className={`click ${selected === s.nodeId ? "selected" : ""}`} onClick={() => onSelect(s.nodeId)}>
            <span className="rank">#{i + 1}</span>
            <span className="name">{nameOf(scenario, s.nodeId)}</span>
            <span className="time">{s.dependentCriticalCount} critical</span>
          </li>
        ))}
      </ul>
      {selected && (() => {
        const s = spof.find((x) => x.nodeId === selected);
        if (!s) return null;
        return (
          <p className="warn">
            ⚠ {s.dependentCriticalCount} critical services rely on {nameOf(scenario, s.nodeId)}:{" "}
            {s.dependents.map((d) => nameOf(scenario, d)).join(", ")}.
          </p>
        );
      })()}
    </section>
  );
}

/** Restore lens: what to fix first (stretch, Phase 4). */
export function RestorePanel({ view, onSelect }: P & { onSelect: (id: NodeId) => void }) {
  const { scenario, restoration } = view;
  return (
    <section className="panel">
      <h2>Fix This First</h2>
      {restoration.length === 0 && <p className="muted">Nothing to repair.</p>}
      <ul className="rows">
        {restoration.map((r, i) => (
          <li key={r.nodeId} className="click" onClick={() => onSelect(r.nodeId)}>
            <span className="rank">#{i + 1}</span>
            <span className="name">{nameOf(scenario, r.nodeId)}</span>
            <span className="time">saves {r.servicesSaved}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LensPanel({ view, lens, selected, onSelect }: P & { lens: Lens; selected: NodeId | null; onSelect: (id: NodeId) => void }) {
  if (lens === "cascade") return <CascadePanel view={view} selected={selected} />;
  if (lens === "risk") return <RiskPanel view={view} selected={selected} onSelect={onSelect} />;
  if (lens === "restore") return <RestorePanel view={view} onSelect={onSelect} />;
  return <WarningBoard view={view} />;
}

export function DevicesPanel({ view }: P) {
  const last = new Map<string, { name: string; ts: number }>();
  for (const e of view.events) {
    const prev = last.get(e.deviceId);
    const name = e.kind === "heartbeat" ? e.deviceName : prev?.name ?? e.deviceId;
    if (!prev || e.ts > prev.ts) last.set(e.deviceId, { name, ts: e.ts });
    else if (e.kind === "heartbeat") prev.name = e.deviceName;
  }
  return (
    <section className="panel">
      <h2>Devices</h2>
      <ul className="rows">
        {[...last.entries()].map(([id, d]) => {
          const age = view.now - d.ts;
          return (
            <li key={id} className={age > 3 * 60_000 ? "stale" : ""}>
              <span className="dot" style={{ background: age > 3 * 60_000 ? STATUS_COLOR.unknown : STATUS_COLOR.working }} />
              <span className="name">{d.name}</span>
              <span className="time">{ago(age)}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Teleprinter timeline: newest at the top. */
export function Timeline({ view }: P) {
  const { scenario } = view;
  const lines = [...view.events]
    .sort((a, b) => b.ts - a.ts || (a.id < b.id ? 1 : -1))
    .filter((e) => e.kind !== "heartbeat")
    .map((e) => {
      const t = clock(e.ts);
      if (e.kind === "report")
        return { id: e.id, text: `${t}  ${e.deviceId.toUpperCase()}  ${nameOf(scenario, e.nodeId).toUpperCase()} ${e.status.toUpperCase()}${e.backupRunning ? " (ON BACKUP)" : ""}${e.note ? ` · ${e.note}` : ""}` };
      if (e.kind === "restored") return { id: e.id, text: `${t}  ${e.deviceId.toUpperCase()}  ${nameOf(scenario, e.nodeId).toUpperCase()} RESTORED` };
      return { id: e.id, text: `${t}  ${e.deviceId.toUpperCase()}  SCENARIO RESET` };
    });
  return (
    <section className="panel timeline">
      <h2>Teleprinter</h2>
      <pre>{lines.length ? lines.map((l) => l.text).join("\n") : "AWAITING REPORTS..."}</pre>
    </section>
  );
}

/**
 * Intelligence Evolved: the four stages, lit by real activity. When the event log changes, the
 * stages light in order (the pipeline really does run in that order on each update).
 */
export function StagesPanel({ view }: P) {
  const [lit, setLit] = useState(-1);
  const sig = `${view.events.length}:${view.events[view.events.length - 1]?.id ?? ""}`;
  const first = useRef(true);
  useEffect(() => {
    if (first.current && view.events.length === 0) return;
    first.current = false;
    const timers = [0, 1, 2, 3].map((i) => setTimeout(() => setLit(i), i * 350));
    timers.push(setTimeout(() => setLit(-1), 4 * 350 + 1800));
    return () => timers.forEach(clearTimeout);
  }, [sig]);

  const reports = view.events.filter((e) => e.kind === "report" || e.kind === "restored").length;
  const recentDevices = new Set(view.events.filter((e) => view.now - e.ts < 3 * 60_000).map((e) => e.deviceId)).size;
  const preds = Object.values(view.predictions);
  const failed = preds.filter((p) => p.status === "failed").length;
  const atRisk = preds.filter((p) => p.status === "struggling" && p.failAt !== undefined).length;

  const stages = [
    { name: "Collection", detail: `${reports} field reports` },
    { name: "Processing", detail: `${view.events.length} events merged` },
    { name: "Analysis", detail: `${failed} failed · ${atRisk} at risk` },
    { name: "Dissemination", detail: `${recentDevices} devices in sync` },
  ];
  return (
    <section className="panel stages">
      {stages.map((s, i) => (
        <div key={s.name} className={`stage ${lit >= i ? "lit" : ""}`}>
          <span className="num">{i + 1}</span>
          <span className="sname">{s.name}<small>{s.detail}</small></span>
        </div>
      ))}
    </section>
  );
}

/** What-if mode: hypothetical breaks and what they would change. Never touches the real state. */
export function WhatIfPanel({ view, real, broken, onUnbreak, onExit }: P & {
  real: Record<NodeId, Prediction>; broken: NodeId[]; onUnbreak: (id: NodeId) => void; onExit: () => void;
}) {
  const { scenario, predictions, now } = view;
  const changed = scenario.nodes
    .filter((n) => !broken.includes(n.id))
    .map((n) => ({ n, was: real[n.id], will: predictions[n.id] }))
    .filter(({ was, will }) => will.failAt !== undefined && (was.failAt === undefined || will.failAt < was.failAt))
    .sort((a, b) => a.will.failAt! - b.will.failAt!);
  const when = (p?: Prediction) => (p?.failAt === undefined ? "OK" : p.failAt <= now ? "NOW" : countdown(p.failAt - now));
  return (
    <section className="panel whatif-panel">
      <h2>What-if (inferred, not real)</h2>
      <p className="muted">Click services on the map to break them. Real reports are untouched.</p>
      {broken.length === 0 ? (
        <p className="big">Nothing broken yet.</p>
      ) : (
        <>
          <ul className="rows">
            {broken.map((id) => (
              <li key={id} className="click" onClick={() => onUnbreak(id)} title="Click to un-break">
                <span className="dot hatch" />
                <span className="name">{nameOf(scenario, id)}</span>
                <span className="time">BROKEN ✕</span>
              </li>
            ))}
          </ul>
          <h2 style={{ marginTop: 14 }}>Would change</h2>
          {changed.length === 0 && <p className="muted">No knock-on effects.</p>}
          <ul className="rows">
            {changed.map(({ n, was, will }) => (
              <li key={n.id}>
                <span className="name">{n.name}</span>
                <span className="time"><s className="muted">{when(was)}</s> → <b className="amber">{when(will)}</b></span>
              </li>
            ))}
          </ul>
        </>
      )}
      <button className="exit" onClick={onExit}>Exit what-if</button>
    </section>
  );
}
