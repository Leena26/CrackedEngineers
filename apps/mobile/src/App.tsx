import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeCascade,
  deriveState,
  restorationPlan,
  singlePointsOfFailure,
  whatIf,
  type DominoEvent,
  type NodeId,
  type Scenario,
} from "@domino/engine";
import type { Runtime } from "./lib/runtime";
import { MapView, ReportSheet, Tile, useLongPress } from "./ui/components";
import { fmtAbout, fmtAgo, fmtCountdown } from "./ui/format";

interface Banner {
  id: number;
  text: string;
  undo?: () => void;
}
interface Toast {
  id: number;
  text: string;
}

const STAGES = ["Collect", "Process", "Analyse", "Disseminate"] as const;
type Stage = (typeof STAGES)[number];

export function App({ rt, scenario }: { rt: Runtime; scenario: Scenario }) {
  const [, force] = useState(0);
  const rerender = useCallback(() => force((x) => x + 1), []);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [view, setView] = useState<"tiles" | "map">("tiles");
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [whatIfMode, setWhatIfMode] = useState(false);
  const [broken, setBroken] = useState<NodeId[]>([]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flash, setFlash] = useState<Set<NodeId>>(new Set());
  const [stageAt, setStageAt] = useState<Partial<Record<Stage, number>>>({});
  const [showSettings, setShowSettings] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const seqRef = useRef(0);

  const store = rt.store;
  const nodeById = useMemo(() => new Map(scenario.nodes.map((n) => [n.id, n])), [scenario]);
  const light = (...s: Stage[]) => setStageAt((prev) => ({ ...prev, ...Object.fromEntries(s.map((x) => [x, Date.now()])) }));

  // clock + connectivity
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      clearInterval(t);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // react to store / sync changes
  useEffect(() => {
    const u1 = store.subscribe((c) => {
      setNow(Date.now());
      if (c.kind === "remote") {
        light("Collect", "Process", "Analyse");
        const visible = c.events.filter((e) => e.kind !== "heartbeat");
        if (visible.length) {
          const ids = visible.flatMap((e) => (e.kind === "report" || e.kind === "restored" ? [e.nodeId] : []));
          setFlash(new Set(ids));
          setTimeout(() => setFlash(new Set()), 2500);
          for (const e of visible.slice(-3)) pushToast(`Received from ${store.nameOf(e.deviceId)}: ${describeEvent(e)}`);
        }
      } else if (c.events.some((e) => e.kind !== "heartbeat")) {
        light("Collect", "Analyse", "Disseminate");
      }
    });
    const u2 = rt.hub.subscribe(rerender);
    const u3 = rt.lan.subscribe(rerender);
    return () => {
      u1();
      u2();
      u3();
    };
  }, [rt]);

  function describeEvent(e: DominoEvent): string {
    if (e.kind === "report") return `${nodeById.get(e.nodeId)?.name ?? e.nodeId}: ${e.status === "struggling" ? "Struggling" : e.status === "failed" ? "Failed" : "Working"}`;
    if (e.kind === "restored") return `${nodeById.get(e.nodeId)?.name ?? e.nodeId}: Restored`;
    if (e.kind === "reset") return "Demo reset";
    return "";
  }

  function pushToast(text: string) {
    const id = ++seqRef.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }

  // ---- the model ----
  const events = store.events;
  const states = useMemo(() => deriveState(scenario, events, now), [scenario, events, now]);
  const realPreds = useMemo(() => computeCascade(scenario, states, now), [scenario, states, now]);
  const preds = useMemo(
    () => (whatIfMode && broken.length ? whatIf(scenario, states, broken, now) : realPreds),
    [whatIfMode, broken, scenario, states, now, realPreds],
  );
  const spof = useMemo(() => singlePointsOfFailure(scenario), [scenario]);
  const plan = useMemo(() => restorationPlan(scenario, states, now), [scenario, states, now]);

  const upcoming = scenario.nodes
    .map((n) => ({ n, p: preds[n.id] }))
    .filter(({ p }) => p.failAt !== undefined && p.status !== "failed")
    .sort((a, b) => a.p.failAt! - b.p.failAt!);
  const failedCount = scenario.nodes.filter((n) => preds[n.id].status === "failed").length;

  // ---- actions ----
  function payoff(nodeId: NodeId, status: string): string {
    const name = nodeById.get(nodeId)!.name;
    if (status !== "failed") return `Saved. ${name} marked ${status}.`;
    const st = deriveState(scenario, store.events, Date.now());
    const pr = computeCascade(scenario, st, Date.now());
    // Lead with the first critical service at risk (hospital, care home...), else any.
    const atRisk = scenario.nodes
      .filter((n) => n.id !== nodeId && pr[n.id].cause.includes(nodeId) && pr[n.id].status !== "failed" && pr[n.id].failAt !== undefined)
      .sort((a, b) => pr[a.id].failAt! - pr[b.id].failAt!);
    const next = atRisk.find((n) => n.critical) ?? atRisk[0];
    const fix = restorationPlan(scenario, st, Date.now())[0];
    let text = `${name} failed.`;
    if (next) text += ` ${next.name} goes down in ${fmtAbout(pr[next.id].minutesLeft ?? 0)}.`;
    if (fix && fix.servicesSaved > 0) text += ` Fix this first: ${nodeById.get(fix.nodeId)!.name}.`;
    return text;
  }

  function file(nodeId: NodeId, status: "working" | "struggling" | "failed", backupRunning?: boolean, note?: string) {
    const prev = states[nodeId];
    const ev = store.append({ kind: "report", nodeId, status, ...(backupRunning !== undefined ? { backupRunning } : {}), ...(note ? { note } : {}) });
    setSelected(null);
    showBanner(`${payoff(nodeId, status)} Saved. Will send to other devices when nearby.`, () => undoTo(nodeId, prev, ev.id));
  }

  function restore(nodeId: NodeId) {
    const prev = states[nodeId];
    const ev = store.append({ kind: "restored", nodeId });
    setSelected(null);
    showBanner(`${nodeById.get(nodeId)!.name} restored. Saved. Will send to other devices when nearby.`, () => undoTo(nodeId, prev, ev.id));
  }

  /** Undo never edits the log: it appends the previous status again. */
  function undoTo(nodeId: NodeId, prev: (typeof states)[string], _undoneId: string) {
    if (prev.reportedAt === undefined || prev.restored) store.append({ kind: "restored", nodeId });
    else
      store.append({
        kind: "report",
        nodeId,
        status: prev.status === "unknown" ? "working" : prev.status,
        ...(prev.backupRunning !== undefined ? { backupRunning: prev.backupRunning } : {}),
      });
    setBanner(null);
    pushToast("Undone");
  }

  function showBanner(text: string, undo?: () => void) {
    const id = ++seqRef.current;
    setBanner({ id, text, undo });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), 10_000);
  }

  function tapNode(id: NodeId) {
    if (whatIfMode) setBroken((b) => (b.includes(id) ? b.filter((x) => x !== id) : [...b, id]));
    else setSelected(id);
  }

  function demoReset() {
    store.append({ kind: "reset", scenarioId: scenario.id });
    setShowReset(false);
    setWhatIfMode(false);
    setBroken([]);
    pushToast("Demo reset: every service green. Sent to all devices.");
  }

  const titlePress = useLongPress(() => setShowReset(true));

  // ---- status bar values ----
  const peers = [...rt.hub.peers.values()];
  const lastSync = Math.max(rt.hub.lastSyncAt ?? 0, rt.lan.lastOkAt ?? 0);
  const nearbyErr = rt.settings?.nearbyEnabled ? (rt.nearby as { lastError?: string }).lastError : undefined;
  const radioProblem = nearbyErr
    ? /bluetooth is off/i.test(nearbyErr)
      ? "Turn on Bluetooth"
      : /permission/i.test(nearbyErr)
        ? "Allow nearby access"
        : "Radio problem"
    : undefined;
  const baseOk =rt.lan.url && rt.lan.lastOkAt && now - rt.lan.lastOkAt < 15_000;

  return (
    <div className={`app ${whatIfMode ? "whatif" : ""}`}>
      <header className="bar">
        <div className="brand" {...titlePress} data-testid="title">
          <span className="brand-name">DOMINO</span>
          <span className="brand-sub">Civil Defence · Field Unit · {store.identity.deviceName}</span>
        </div>
        <div className="status">
          <span className={`pill ${online ? "pill-on" : "pill-off"}`} data-testid="net">{online ? "Online" : "Offline"}</span>
          <span className={`pill ${peers.length ? "pill-on" : ""}`} data-testid="peers">{peers.length} nearby</span>
          {radioProblem && <span className="pill pill-warn" data-testid="radio">{radioProblem}</span>}
          {rt.lan.url && <span className={`pill ${baseOk ? "pill-on" : "pill-warn"}`}>Base {baseOk ? "linked" : "not reached"}</span>}
          <span className="pill" data-testid="synced">Synced {lastSync ? fmtAgo(now - lastSync) : "never"}</span>
        </div>
        <div className="actions">
          <button className={`btn ${whatIfMode ? "btn-on" : ""}`} onClick={() => { setWhatIfMode(!whatIfMode); setBroken([]); }}>
            {whatIfMode ? "Exit what-if" : "What if…"}
          </button>
          <button className="btn" onClick={() => setView(view === "tiles" ? "map" : "tiles")}>{view === "tiles" ? "Map" : "List"}</button>
          <button className="btn" onClick={() => setShowSettings(true)} aria-label="Settings">⚙</button>
        </div>
      </header>

      {whatIfMode && (
        <div className="whatif-bar">WHAT-IF MODE · Tap services to imagine them failing · Nothing is reported or sent{broken.length ? ` · ${broken.length} broken` : ""}</div>
      )}

      <main className="main">
        <section className="board">
          {view === "tiles" ? (
            <div className="tiles">
              {scenario.nodes.map((n) => (
                <Tile
                  key={n.id}
                  node={n}
                  state={states[n.id]}
                  pred={preds[n.id]}
                  now={now}
                  reporterName={states[n.id].byDevice ? store.nameOf(states[n.id].byDevice!) : undefined}
                  flash={flash.has(n.id)}
                  whatIf={whatIfMode}
                  onTap={() => tapNode(n.id)}
                />
              ))}
            </div>
          ) : (
            <MapView scenario={scenario} states={states} preds={preds} flash={flash} onTap={tapNode} />
          )}
        </section>

        <aside className="side">
          <div className="panel">
            <h2>Four-Minute Warning</h2>
            <div className="panel-sub">What happens next{failedCount ? ` · ${failedCount} down now` : ""}</div>
            {upcoming.length === 0 ? (
              <div className="empty">{failedCount ? "No further failures predicted." : "All quiet. Every service is working."}</div>
            ) : (
              <ol className="countdowns" data-testid="countdowns">
                {upcoming.slice(0, 6).map(({ n, p }) => (
                  <li key={n.id} className={p.inferred ? "inferred" : ""}>
                    <span className="cd-time">{fmtCountdown(p.failAt! - now)}</span>
                    <span className="cd-name">{n.name}</span>
                    <span className="cd-why">because {nodeById.get(p.cause[0])?.name ?? "?"} {p.cause.length > 2 ? "(knock-on)" : "failed"}</span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {plan[0] && plan[0].servicesSaved > 0 && !whatIfMode && (
            <div className="panel fix">
              <h2>Fix this first</h2>
              <div className="fix-name">{nodeById.get(plan[0].nodeId)?.name}</div>
              <div className="panel-sub">Repairing it saves {plan[0].servicesSaved} other service{plan[0].servicesSaved === 1 ? "" : "s"}</div>
            </div>
          )}

          <div className="panel">
            <h2>Weak spots</h2>
            {spof.slice(0, 2).map((s) => (
              <div key={s.nodeId} className="weak">
                <b>{s.dependentCriticalCount}</b> critical services all rely on <b>{nodeById.get(s.nodeId)?.name}</b>
              </div>
            ))}
          </div>

          <div className="stages">
            {STAGES.map((s) => (
              <span key={s} className={`stage ${stageAt[s] && now - stageAt[s]! < 3000 ? "lit" : ""}`}>{s}</span>
            ))}
          </div>
          <div className="illustrative">Fictional, illustrative scenario. Not real infrastructure data.</div>
        </aside>
      </main>

      {selected && (
        <ReportSheet
          node={nodeById.get(selected)!}
          state={states[selected]}
          pred={realPreds[selected]}
          onReport={(s, b, note) => file(selected, s, b, note)}
          onRestored={() => restore(selected)}
          onClose={() => setSelected(null)}
        />
      )}

      {banner && (
        <div className="banner" data-testid="banner">
          <span>{banner.text}</span>
          {banner.undo && <button className="btn" onClick={banner.undo}>Undo</button>}
        </div>
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className="toast">{t.text}</div>
        ))}
      </div>

      {showReset && (
        <div className="sheet-backdrop" onClick={() => setShowReset(false)}>
          <div className="sheet small" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">Demo mode</div>
            <p>Load the Manchester scenario with every service green, on this and every connected device.</p>
            <div className="row">
              <button className="big green" onClick={demoReset}>Reset demo</button>
              <button className="big ghost" onClick={() => setShowReset(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {showSettings && <SettingsSheet rt={rt} onClose={() => { setShowSettings(false); rerender(); }} />}
    </div>
  );
}

function SettingsSheet({ rt, onClose }: { rt: Runtime; onClose: () => void }) {
  const [url, setUrl] = useState(rt.settings.baseStationUrl);
  const [nearby, setNearby] = useState(rt.settings.nearbyEnabled);
  const n = rt.nearby as { lastError?: string; log?: string[] };
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <div className="sheet-title">Settings</div>
          <button className="btn-ghost" onClick={onClose}>Close</button>
        </div>
        <label className="field">
          <span>Base station address (laptop on the same hotspot)</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.43.10:8787" inputMode="url" />
        </label>
        <div className="extra-row">
          <span>Device-to-device (Bluetooth / Wi-Fi Direct)</span>
          <button className={`chip ${nearby ? "on" : ""}`} onClick={() => setNearby(true)}>On</button>
          <button className={`chip ${!nearby ? "on" : ""}`} onClick={() => setNearby(false)}>Off</button>
        </div>
        <div className="row">
          <button
            className="big green"
            onClick={async () => {
              await rt.updateSettings({ baseStationUrl: url.trim(), nearbyEnabled: nearby });
              onClose();
            }}
          >
            Save
          </button>
        </div>
        <div className="diag">
          <div>Device: {rt.store.identity.deviceName} ({rt.store.identity.deviceId})</div>
          <div>Events stored: {rt.store.events.length}</div>
          <div>Nearby peers: {[...rt.hub.peers.values()].map((p) => p.name).join(", ") || "none"}</div>
          {n.lastError && <div>Nearby: {n.lastError}</div>}
          {rt.lan.lastError && <div>Base station: {rt.lan.lastError}</div>}
          {n.log?.slice(-6).map((l, i) => <div key={i} className="log">{l}</div>)}
        </div>
      </div>
    </div>
  );
}
