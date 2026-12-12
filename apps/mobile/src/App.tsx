import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { computeCascade, deriveState, type DominoEvent, type NodeId, type Scenario } from "@domino/engine";
import type { Runtime } from "./lib/runtime";
import { ReportSheet, ServiceRow, useLongPress } from "./ui/components";
import { fmtAbout, GROUPS, STATUS_WORD } from "./ui/format";

interface Banner {
  id: number;
  text: string;
  undo?: () => void;
}
interface Toast {
  id: number;
  text: string;
}

/**
 * Field app for a lay user: see the state of local services, report what you see.
 * Analysis (weak spots, repair ranking, what-if, metrics) lives on the web dashboard.
 */
export function App({ rt, scenario }: { rt: Runtime; scenario: Scenario }) {
  const [, force] = useState(0);
  const rerender = useCallback(() => force((x) => x + 1), []);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flash, setFlash] = useState<Set<NodeId>>(new Set());
  const [menu, setMenu] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const seqRef = useRef(0);

  const store = rt.store;
  const nodeById = useMemo(() => new Map(scenario.nodes.map((n) => [n.id, n])), [scenario]);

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

  useEffect(() => {
    const u1 = store.subscribe((c) => {
      setNow(Date.now());
      if (c.kind !== "remote") return;
      const visible = c.events.filter((e) => e.kind !== "heartbeat");
      if (!visible.length) return;
      const ids = visible.flatMap((e) => (e.kind === "report" || e.kind === "restored" ? [e.nodeId] : []));
      setFlash(new Set(ids));
      setTimeout(() => setFlash(new Set()), 2500);
      for (const e of visible.slice(-3)) pushToast(`${store.nameOf(e.deviceId)} reported: ${describeEvent(e)}`);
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
    const name = (id: string) => nodeById.get(id)?.name ?? id;
    if (e.kind === "report") return `${name(e.nodeId)} ${STATUS_WORD[e.status]}`;
    if (e.kind === "restored") return `${name(e.nodeId)} fixed`;
    if (e.kind === "reset") return "everything reset";
    return "";
  }

  function pushToast(text: string) {
    const id = ++seqRef.current;
    setToasts((t) => [...t.slice(-2), { id, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000);
  }

  // ---- model ----
  const events = store.events;
  const states = useMemo(() => deriveState(scenario, events, now), [scenario, events, now]);
  const preds = useMemo(() => computeCascade(scenario, states, now), [scenario, states, now]);

  /** The one thing a lay user should know: what goes down next (critical services first). */
  const alert = useMemo(() => {
    const upcoming = scenario.nodes
      .filter((n) => preds[n.id].failAt !== undefined && preds[n.id].status !== "failed")
      .sort((a, b) => preds[a.id].failAt! - preds[b.id].failAt!);
    const next = upcoming.find((n) => n.critical) ?? upcoming[0];
    const down = scenario.nodes.filter((n) => preds[n.id].status === "failed").length;
    if (next) {
      const root = nodeById.get(preds[next.id].cause[0]);
      return {
        tone: "warn" as const,
        title: `${next.name} may stop working in ${fmtAbout(preds[next.id].minutesLeft ?? 0)}`,
        sub: root && root.id !== next.id ? `Because ${root.name} is not working` : undefined,
      };
    }
    if (down) return { tone: "bad" as const, title: `${down} service${down === 1 ? " is" : "s are"} not working`, sub: "Nothing else is expected to fail." };
    return { tone: "ok" as const, title: "All services OK", sub: "Tap a service to report what you see." };
  }, [scenario, preds, nodeById]);

  // ---- actions ----
  function afterReport(nodeId: NodeId, status: "working" | "struggling" | "failed"): string {
    const name = nodeById.get(nodeId)!.name;
    if (status !== "failed") return `Thanks. ${name} marked ${STATUS_WORD[status]}.`;
    const t = Date.now();
    const pr = computeCascade(scenario, deriveState(scenario, store.events, t), t);
    const atRisk = scenario.nodes
      .filter((n) => n.id !== nodeId && pr[n.id].cause.includes(nodeId) && pr[n.id].status !== "failed" && pr[n.id].failAt !== undefined)
      .sort((a, b) => pr[a.id].failAt! - pr[b.id].failAt!);
    const next = atRisk.find((n) => n.critical) ?? atRisk[0];
    return next
      ? `Thanks. Because ${name} is not working, ${next.name} may stop in ${fmtAbout(pr[next.id].minutesLeft ?? 0)}.`
      : `Thanks. ${name} marked not working.`;
  }

  function file(nodeId: NodeId, status: "working" | "struggling" | "failed", backupRunning?: boolean, note?: string) {
    const prev = states[nodeId];
    store.append({ kind: "report", nodeId, status, ...(backupRunning !== undefined ? { backupRunning } : {}), ...(note ? { note } : {}) });
    setSelected(null);
    showBanner(afterReport(nodeId, status), () => undoTo(nodeId, prev));
  }

  function restore(nodeId: NodeId) {
    const prev = states[nodeId];
    store.append({ kind: "restored", nodeId });
    setSelected(null);
    showBanner(`Thanks. ${nodeById.get(nodeId)!.name} marked fixed.`, () => undoTo(nodeId, prev));
  }

  /** Undo never edits the log: it appends the previous status again. */
  function undoTo(nodeId: NodeId, prev: (typeof states)[string]) {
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

  function demoReset() {
    store.append({ kind: "reset", scenarioId: scenario.id });
    setMenu(false);
    pushToast("Reset: every service OK, on all devices");
  }

  const titlePress = useLongPress(() => setMenu(true));

  // ---- one-sentence connection status ----
  const peers = rt.hub.peers.size;
  const baseOk = !!rt.lan.url && !!rt.lan.lastOkAt && now - rt.lan.lastOkAt < 15_000;
  const nearbyErr = rt.settings?.nearbyEnabled ? (rt.nearby as { lastError?: string }).lastError : undefined;
  const conn = online ? "Online" : "No internet";
  const sharing = nearbyErr
    ? /bluetooth is off/i.test(nearbyErr)
      ? "Turn on Bluetooth to share"
      : "Allow nearby access to share"
    : peers
      ? `Sharing with ${peers} nearby device${peers === 1 ? "" : "s"}`
      : "Looking for nearby devices…";
  const connTone = nearbyErr ? "warn" : peers || baseOk ? "ok" : "idle";

  return (
    <div className="app">
      <header className="bar">
        <div className="brand" {...titlePress} data-testid="title">
          <span className="brand-name">Domino</span>
          <span className="brand-sub">{store.identity.deviceName}</span>
        </div>
        <div className={`conn conn-${connTone}`} data-testid="conn">
          <span className="conn-dot" />
          <span>
            <b data-testid="net">{conn}</b> · <span data-testid="peers">{sharing}</span>
            {baseOk && " · Control room connected"}
          </span>
        </div>
      </header>

      <div className={`alert alert-${alert.tone}`} data-testid="alert">
        <div className="alert-title">{alert.title}</div>
        {alert.sub && <div className="alert-sub">{alert.sub}</div>}
      </div>

      <main className="list" data-testid="list">
        {GROUPS.map((g) => {
          const nodes = scenario.nodes.filter((n) => g.sectors.includes(n.sector));
          if (!nodes.length) return null;
          return (
            <section key={g.title} className="group">
              <h2>{g.title}</h2>
              {nodes.map((n) => (
                <ServiceRow key={n.id} node={n} state={states[n.id]} pred={preds[n.id]} now={now} flash={flash.has(n.id)} nameOf={(id) => nodeById.get(id)?.name ?? id} onTap={() => setSelected(n.id)} />
              ))}
            </section>
          );
        })}
      </main>

      <footer className="foot">Example town. The services and times shown are made up for this demo.</footer>

      {selected && (
        <ReportSheet
          node={nodeById.get(selected)!}
          state={states[selected]}
          pred={preds[selected]}
          now={now}
          onReport={(s, b, note) => file(selected, s, b, note)}
          onRestored={() => restore(selected)}
          onClose={() => setSelected(null)}
        />
      )}

      {banner && (
        <div className="banner" data-testid="banner">
          <span>{banner.text}</span>
          <span className="banner-note">Saved. It will be shared with other devices when they are nearby.</span>
          {banner.undo && <button className="btn" onClick={banner.undo}>Undo</button>}
        </div>
      )}

      <div className="toasts">
        {toasts.map((t) => (
          <div key={t.id} className="toast">{t.text}</div>
        ))}
      </div>

      {menu && (
        <div className="sheet-backdrop center" onClick={() => setMenu(false)}>
          <div className="sheet small" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-title">Demo controls</div>
            <button className="big ok" onClick={demoReset}>Reset demo (all devices)</button>
            <button className="big plain" onClick={() => { setMenu(false); setShowSettings(true); }}>Settings</button>
            <button className="btn-text" onClick={() => setMenu(false)}>Cancel</button>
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
          <div className="sheet-titles"><div className="sheet-title">Settings</div></div>
          <button className="btn-close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <label className="field">
          <span>Control room address (laptop on the same Wi-Fi)</span>
          <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.43.10:8787" inputMode="url" />
        </label>
        <div className="extra-row">
          <span>Share with nearby devices (Bluetooth / Wi-Fi Direct)</span>
          <button className={`chip ${nearby ? "on" : ""}`} onClick={() => setNearby(true)}>On</button>
          <button className={`chip ${!nearby ? "on" : ""}`} onClick={() => setNearby(false)}>Off</button>
        </div>
        <button
          className="big ok"
          onClick={async () => {
            await rt.updateSettings({ baseStationUrl: url.trim(), nearbyEnabled: nearby });
            onClose();
          }}
        >
          Save
        </button>
        <div className="diag">
          <div>Device: {rt.store.identity.deviceName} ({rt.store.identity.deviceId})</div>
          <div>Reports stored: {rt.store.events.length}</div>
          <div>Nearby: {[...rt.hub.peers.values()].map((p) => p.name).join(", ") || "none"}</div>
          {n.lastError && <div>Radio: {n.lastError}</div>}
          {rt.lan.lastError && <div>Control room: {rt.lan.lastError}</div>}
          {n.log?.slice(-5).map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
    </div>
  );
}
