import { useEffect, useRef, useState } from "react";
import { activeEvents, buildSitrep, checkRequests, corroborate, type Corroboration } from "@domino/engine";
import { CONTROL_ROOM_ID, sendCheckRequest } from "../data/send";
import type { NodeId, Prediction } from "@domino/engine";
import type { DominoView } from "../data/useDominoState";
import type { Lens } from "../App";
import { ago, countdown, nameOf } from "../format";
import { buildReports, GRADE, reachedText } from "../data/reports";
import { STATUS_COLOR } from "./Graph";

type P = { view: DominoView };

/** Overview: how bad is it, what fails next, what to do first. Nothing else. */
export function OverviewPanel({ view, onSelect, onFix }: P & { onSelect: (id: NodeId) => void; onFix: (id: NodeId) => void }) {
  const { scenario, predictions, restoration, now } = view;
  const nodes = scenario.nodes.map((n) => ({ n, p: predictions[n.id] }));
  const down = nodes.filter(({ p }) => p?.status === "failed");
  const atRisk = nodes
    .filter(({ p }) => p?.status !== "failed" && p?.failAt !== undefined)
    .sort((a, b) => a.p.failAt! - b.p.failAt!);
  const ok = nodes.length - down.length - atRisk.length;
  const fix = restoration.find((r) => r.servicesSaved > 0);

  return (
    <section className="panel overview">
      <div className="tally">
        <div className="t bad"><b>{down.length}</b>failed</div>
        <div className="t warn-t"><b>{atRisk.length}</b>at risk</div>
        <div className="t ok"><b>{ok}</b>OK</div>
      </div>

      {down.length === 0 && atRisk.length === 0 && <p className="calm">All services holding. Nothing predicted to fail.</p>}

      {down.length > 0 && (
        <p className="down-now"><span>Down now</span> {down.map(({ n }) => n.name).join(" · ")}</p>
      )}

      {view.silence.length > 0 && (
        <div className="no-contact">
          <span className="q">?</span>
          <div>
            <p className="nc-k">No contact · possibly failed <i>(inference)</i></p>
            {view.silence.map((q) => (
              <p key={q.deviceId}>
                <b>{q.deviceName.split(",")[0]} silent {silentFor(q.silentForMs)}</b> · {q.area.map((id) => nameOf(scenario, id)).join(", ")}
              </p>
            ))}
          </div>
        </div>
      )}

      {fix && (
        <button className="fix" onClick={() => onFix(fix.nodeId)}>
          <span className="fix-k">Fix first</span>
          <span className="fix-t">Repair {nameOf(scenario, fix.nodeId)}</span>
          <span className="fix-s">saves {fix.servicesSaved} service{fix.servicesSaved === 1 ? "" : "s"} in the next 12 h</span>
        </button>
      )}

      {atRisk.length > 0 && (
        <>
          <h2>Four-Minute Warning</h2>
          <ul className="rows">
            {atRisk.map(({ n, p }) => {
              const left = p.failAt! - now;
              return (
                <li key={n.id} className={`click ${left < 60 * 60_000 ? "soon" : ""}`} onClick={() => onSelect(n.id)}>
                  <span className="name">{n.name}<small>{n.bufferLabel ? ` on ${n.bufferLabel}` : ""}</small></span>
                  <span className="time">{countdown(left)}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

/** Cascade lens: explain WHY the selected service fails. */
export function CascadePanel({ view, selected }: P & { selected: NodeId | null }) {
  const { scenario, predictions, now } = view;
  if (!selected) return <section className="panel"><h2>Why does it fail?</h2><p className="muted">Click a service on the map.</p></section>;
  const p = predictions[selected];
  const chain = p?.cause ?? [];
  const c = corroborate(scenario, view.events)[selected];
  return (
    <section className="panel">
      <h2>Why: {nameOf(scenario, selected)}</h2>
      <CorroLine c={c} view={view} />
      <RequestButton view={view} nodeId={selected} />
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

/** "45s" / "4 min" for how long a device has been quiet. */
export const silentFor = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.round(ms / 60_000)} min`);

const HORIZON = 12 * 60 * 60_000;
const failingWithin = (preds: Record<NodeId, Prediction>, now: number) =>
  Object.values(preds).filter((p) => p.failAt !== undefined && p.failAt - now <= HORIZON).length;

/** Restore lens: what to fix first, and a Before / After toggle for the top repair. */
export function RestorePanel({ view, real, onSelect, after, setAfter }: P & {
  real: DominoView; onSelect: (id: NodeId) => void; after: boolean; setAfter: (on: boolean) => void;
}) {
  const { scenario, restoration } = view;
  const top = real.restoration[0];
  const before = failingWithin(real.predictions, real.now);
  const afterN = failingWithin(real.predictionsAfterFix, real.now);
  return (
    <section className="panel">
      <h2>Fix This First</h2>
      {restoration.length === 0 && <p className="muted">Nothing to repair.</p>}
      {top && (
        <>
          <div className="ba">
            <button className={!after ? "on" : ""} onClick={() => setAfter(false)}>Now</button>
            <button className={after ? "on ok" : ""} onClick={() => setAfter(true)}>After repairing {nameOf(scenario, top.nodeId)}</button>
          </div>
          <div className="ba-sum">
            <div className="bad"><b>{before}</b>now</div>
            <span className="arrow">→</span>
            <div className="good"><b>{afterN}</b>after repair</div>
            <p>services down or failing within 12 h</p>
          </div>
        </>
      )}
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

export function LensPanel({ view, real, lens, selected, onSelect, onFix, after, setAfter }: P & {
  real: DominoView; lens: Lens; selected: NodeId | null; onSelect: (id: NodeId) => void; onFix: (id: NodeId) => void;
  after: boolean; setAfter: (on: boolean) => void;
}) {
  if (lens === "cascade") return <CascadePanel view={view} selected={selected} />;
  if (lens === "risk") return <RiskPanel view={view} selected={selected} onSelect={onSelect} />;
  if (lens === "restore") return <RestorePanel view={view} real={real} onSelect={onSelect} after={after} setAfter={setAfter} />;
  return <OverviewPanel view={view} onSelect={onSelect} onFix={onFix} />;
}

/** Masthead badge: are the field teams still reporting? Ochre if any has gone quiet for 3+ min. */
export function DevicesBadge({ view }: P) {
  const last = new Map<string, number>();
  // Only devices heard from since the last demo reset: old devices shouldn't show as quiet.
  for (const e of activeEvents(view.events))
    if (e.deviceId !== CONTROL_ROOM_ID) last.set(e.deviceId, Math.max(last.get(e.deviceId) ?? 0, e.ts));
  const total = last.size;
  const quiet = [...last.values()].filter((ts) => view.now - ts > 3 * 60_000).length;
  if (total === 0) return <span className="badge down">No field devices yet</span>;
  return (
    <span className={`badge ${quiet ? "down" : "live"}`}>
      {quiet ? `${quiet} of ${total} devices quiet` : `${total} field device${total === 1 ? "" : "s"} reporting`}
    </span>
  );
}

const STATUS_WORD: Record<string, string> = { failed: "Not working", struggling: "Problems", working: "OK" };

/** The last few things that came in from the field. Newest first, with source grading and photos. */
export function LatestReports({ view }: P) {
  const names = new Map<string, string>();
  for (const e of view.events) if (e.kind === "heartbeat") names.set(e.deviceId, e.deviceName.split(",")[0]);
  const items = buildReports(view.events).reverse().slice(0, 5);
  return (
    <section className="panel latest">
      <h2>Latest reports</h2>
      {items.length === 0 && <p className="muted">Nothing from the field yet.</p>}
      <ul className="feed">
        {items.map((e) => {
          const who = names.get(e.deviceId) ?? e.deviceId;
          const status = e.kind === "restored" ? "fixed" : e.status!;
          const word = e.kind === "restored" ? "Fixed" : STATUS_WORD[e.status!];
          const g = e.details?.howKnown ? GRADE[e.details.howKnown] : undefined;
          const hazards = e.details?.hazards?.join(", ");
          return (
            <li key={e.id} className={e.photo ? "has-photo" : ""}>
              {e.photo && <img className="thumb" src={e.photo} alt="" />}
              <span className="when">{ago(view.now - e.ts)}</span>
              <b>{nameOf(view.scenario, e.nodeId)}</b> <span className={`st st-${status}`}>{word}</span>
              {e.backupRunning ? <span className="muted"> · on backup</span> : null}
              {g && <span className={`grade ${g.cls}`}>{g.label}</span>}
              <i>{who}{hazards ? ` · ${hazards}` : e.note ? ` · “${e.note}”` : ""}</i>
              {(() => { const t = reachedText(e.id, view.events, view.now); return t ? <i className="reached">✓ {t}</i> : null; })()}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Intelligence Evolved: the four stages, as a thin strip. When the event log changes they light in
 * order (the pipeline really does run in that order on each update).
 */
export function StagesStrip({ view }: P) {
  const [lit, setLit] = useState(-1);
  // Heartbeats are not new information: only reports, fixes, requests and resets run the cycle.
  const news = view.events.filter((e) => e.kind !== "heartbeat");
  const sig = `${news.length}:${news[news.length - 1]?.id ?? ""}`;
  const first = useRef(true);
  useEffect(() => {
    if (first.current && news.length === 0) return;
    first.current = false;
    const timers = [0, 1, 2, 3, 4].map((i) => setTimeout(() => setLit(i), i * 350));
    timers.push(setTimeout(() => setLit(-1), 5 * 350 + 1800));
    return () => timers.forEach(clearTimeout);
  }, [sig]);

  const openChecks = checkRequests(view.events).filter((r) => !r.answer).length;
  return (
    <div className="stages-strip" title="Intelligence cycle: lights up as each update flows through">
      {["Direct", "Collect", "Process", "Analyse", "Disseminate"].map((s, i) => (
        <span key={s} className={lit >= i ? "lit" : ""}>
          {s}{i === 0 && openChecks ? <em className="n">{openChecks}</em> : null}
        </span>
      ))}
    </div>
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


/** How far to trust the current picture of one service (No Time to Lie). */
export function corroLabel(c: Corroboration | undefined, names: (id: string) => string): { cls: string; text: string } {
  if (!c || c.level === "none") return { cls: "muted", text: "No reports: assumed working" };
  if (c.level === "confirmed") return { cls: "ok", text: `Confirmed by ${c.agree.length} devices${c.firstHand ? ` · ${c.firstHand} first-hand` : ""}` };
  if (c.level === "unverified") return { cls: "warn", text: "UNVERIFIED: one second-hand report. Request a check." };
  if (c.level === "disputed")
    return { cls: "bad", text: `DISPUTED: ${c.disagree.map((d) => `${names(d.deviceId)} says ${d.status}`).join(", ")}` };
  return { cls: "muted", text: c.firstHand ? "One first-hand report" : "One report" };
}

function deviceNamer(view: DominoView) {
  const m = new Map<string, string>();
  for (const e of view.events) if (e.kind === "heartbeat") m.set(e.deviceId, e.deviceName);
  return (id: string) => m.get(id) ?? id;
}

function CorroLine({ c, view }: { c?: Corroboration; view: DominoView }) {
  const l = corroLabel(c, deviceNamer(view));
  return <p className={`corro-line ${l.cls}`}>{l.text}</p>;
}

/** Direction: the control room asks the field to go and check a service. */
function RequestButton({ view, nodeId }: { view: DominoView; nodeId: NodeId }) {
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  if (view.source !== "live") return <p className="muted">Check requests need the live base station.</p>;
  const open = checkRequests(view.events).some((r) => r.request.nodeId === nodeId && !r.answer);
  return (
    <button
      className="request-btn"
      disabled={state === "sending"}
      onClick={async () => {
        setState("sending");
        setState((await sendCheckRequest(view.events, nodeId)) ? "sent" : "failed");
      }}
    >
      {state === "sending" ? "Sending…" : state === "failed" ? "Could not reach base station · retry" : open ? "Check requested · ask again" : "Request a check from the field"}
    </button>
  );
}

/** Open and recently answered check requests. */
export function ChecksPanel({ view }: P) {
  const reqs = checkRequests(view.events).filter((r) => !r.answer || view.now - r.answer.ts < 15 * 60_000);
  if (!reqs.length) return null;
  const names = deviceNamer(view);
  return (
    <section className="panel checks">
      <h2>Check requests</h2>
      <ul>
        {reqs.slice(0, 5).map((r) => (
          <li key={r.request.id} className={r.answer ? "answered" : "open"}>
            <b>{nameOf(view.scenario, r.request.nodeId)}</b>
            {r.answer
              ? <> · answered by {names(r.answer.deviceId)}: <b>{r.answer.kind === "restored" ? "fixed" : r.answer.status}</b> · {ago(view.now - r.answer.ts)}</>
              : <> · asked by {names(r.request.deviceId)} · {ago(view.now - r.request.ts)} · <span className="warn">waiting</span></>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** SITREP: the same plain-English situation report every device builds from the same log. Copy or print. */
export function SitrepModal({ view, onClose }: P & { onClose: () => void }) {
  const s = buildSitrep(view.scenario, view.events, view.now);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="panel sitrep-modal" role="dialog" aria-label="Situation report" onClick={(e) => e.stopPropagation()}>
        <h2>Situation report</h2>
        <pre className="sitrep-text">{s.text}</pre>
        <div className="sitrep-actions">
          <button onClick={async () => { try { await navigator.clipboard.writeText(s.text); setCopied(true); } catch { /* text is selectable */ } }}>
            {copied ? "Copied ✓" : "Copy"}
          </button>
          <button onClick={() => window.print()}>Print</button>
          <button onClick={onClose}>Close</button>
        </div>
        <p className="muted">Built from the shared log: every tablet shows the same text.</p>
      </section>
    </div>
  );
}
