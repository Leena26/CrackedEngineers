import type { NodeId } from "@domino/engine";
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

/** Intelligence Evolved: the four stages. Phase 3 lights these from real activity. */
export function StagesPanel() {
  const stages = ["Collection", "Processing", "Analysis", "Dissemination"];
  return (
    <section className="panel stages">
      {stages.map((s, i) => (
        <div key={s} className="stage">
          <span className="num">{i + 1}</span>
          {s}
        </div>
      ))}
    </section>
  );
}
