import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { activeEvents, applyLearning, checkRequests, computeCascade, corroborate, deriveState, learnBuffers, type DominoEvent, type NodeId, type NodeState, type PredictionMap, type Scenario, type StateMap } from "@domino/engine";
import type { Runtime } from "./lib/runtime";
import { Crest, ReportSheet, ServiceRow, TIMING, useLongPress, type FormContext } from "./ui/components";
import { buildLog, DetailsSheet, ReportsLog, type DetailsInput } from "./ui/reports";
import { CorroBadge, GoThere, Receipt, TaskStrip, type GoTarget, type ReceiptCtx } from "./ui/intel";
import { buzz, clack, RIPPLE_STEP_MS, rippleOrder } from "./ui/ripple";
import { COLUMNS, fmtAbout, fmtAgo, GROUPS, STATUS_WORD } from "./ui/format";
import { MicIcon, VoiceSheet, type VoiceReport } from "./ui/voice";
import { defaultRecognizer, type SpeechRecognizer } from "./plugins/speech";

interface Banner {
  id: number;
  text: string;
  /** The report just filed: the banner shows its delivery receipt. */
  eventId?: string;
  undo?: () => void;
}
/** A report just filed, waiting for its optional details. */
interface Filed {
  nodeId: NodeId;
  status: "working" | "struggling" | "failed";
  number: number;
  eventId: string;
  prev: NodeState;
}
interface Toast {
  id: number;
  text: string;
}

/**
 * Field app for a lay user: see the state of local services, report what you see.
 * Analysis (weak spots, repair ranking, what-if, metrics) lives on the web dashboard.
 */
export function App({ rt, scenario: baseScenario, recognizer }: { rt: Runtime; scenario: Scenario; recognizer?: SpeechRecognizer }) {
  const [, force] = useState(0);
  const rerender = useCallback(() => force((x) => x + 1), []);
  const [now, setNow] = useState(Date.now());
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [flash, setFlash] = useState<Set<NodeId>>(new Set());
  const [menu, setMenu] = useState(false);
  const [details, setDetails] = useState<Filed | null>(null);
  const [voice, setVoice] = useState(false);
  const speech = useMemo(() => recognizer ?? defaultRecognizer(), [recognizer]);
  const [log, setLog] = useState<{ onlyNode?: NodeId } | null>(null);
  const [goTo, setGoTo] = useState<GoTarget | null>(null);
  /** Reports from other devices since the log was last opened. */
  const [seenAt, setSeenAt] = useState(Date.now());
  /** nodeId -> position in the falling sequence, while a domino ripple is playing. */
  const [ripple, setRipple] = useState<Map<NodeId, number>>(new Map());
  const rippleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  /** While a ripple plays, rows that haven't toppled yet keep showing the "before" picture. */
  const [rippleBefore, setRippleBefore] = useState<{ states: StateMap; preds: PredictionMap } | null>(null);
  const [rippleStep, setRippleStep] = useState(-1);
  const [showSettings, setShowSettings] = useState(false);
  const seqRef = useRef(0);

  const store = rt.store;
  /**
   * Self-correcting predictions: backup times learned from what actually happened in the field
   * (derived from the shared log, so every device learns the same). All predictions use the
   * learned scenario.
   */
  const learned = useMemo(() => learnBuffers(baseScenario, store.events, now), [baseScenario, store.events, now]);
  const learnedKey = Object.entries(learned).map(([id, l]) => `${id}=${l.learned}`).join(",");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scenario = useMemo(() => applyLearning(baseScenario, learned), [baseScenario, learnedKey]);
  /** Lessons already announced; those present when the app opens are not toasted. */
  const lessonsSeen = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = Object.values(learned).flatMap((l) => l.observations.map((o) => o.reportId));
    if (!lessonsSeen.current) {
      lessonsSeen.current = new Set(ids);
      return;
    }
    for (const [id, l] of Object.entries(learned)) {
      const fresh = l.observations.some((o) => !lessonsSeen.current!.has(o.reportId));
      if (fresh && l.learned !== l.prior) {
        const name = baseScenario.nodes.find((n) => n.id === id)?.name ?? id;
        pushToast(`Learned from the field: ${name} lasts ${fmtAbout(l.learned)}, not ${fmtAbout(l.prior).replace("about ", "")}. Predictions updated.`);
      }
    }
    for (const i of ids) lessonsSeen.current.add(i);
  }, [learned]);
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
      for (const e of visible.slice(-3))
        pushToast(e.kind === "request" ? `${store.nameOf(e.deviceId)} asks: ${describeEvent(e)}` : `${store.nameOf(e.deviceId)} reported: ${describeEvent(e)}`);
      const failed = visible.filter((e) => e.kind === "report" && e.status === "failed");
      if (failed.length) playRipple((failed[failed.length - 1] as { nodeId: NodeId }).nodeId, c.events.map((e) => e.id));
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
    if (e.kind === "request") return `please check ${name(e.nodeId)}`;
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
  /** Each report weighed as evidence: confirmed / unverified / disputed. */
  const corro = useMemo(() => corroborate(baseScenario, events), [baseScenario, events]);
  const requests = useMemo(() => checkRequests(events), [events]);
  const nameOfDevice = (id: string) => (id === store.identity.deviceId ? "You" : store.nameOf(id));
  /** Failures that rest on a single second-hand report: shown, but marked as unverified. */
  const unverifiedRoot = (nodeId: NodeId) => {
    const root = preds[nodeId]?.cause[0];
    // only the knock-on services: the reported service already carries its own "Unverified" badge
    return !!root && root !== nodeId && corro[root]?.level === "unverified" && preds[nodeId].failAt !== undefined;
  };

  /** The one thing a lay user should know: what goes down next (critical services first). */
  const alert = useMemo(() => {
    const upcoming = scenario.nodes
      .filter((n) => preds[n.id].failAt !== undefined && preds[n.id].status !== "failed")
      .sort((a, b) => preds[a.id].failAt! - preds[b.id].failAt!);
    const next = upcoming.find((n) => n.critical) ?? upcoming[0];
    const down = scenario.nodes.filter((n) => preds[n.id].status === "failed").length;
    if (next) {
      const root = nodeById.get(preds[next.id].cause[0]);
      const unverified = !!root && corro[root.id]?.level === "unverified";
      return {
        tone: "warn" as const,
        title: `${next.name} may stop working in ${fmtAbout(preds[next.id].minutesLeft ?? 0)}`,
        sub: root && root.id !== next.id ? `Because ${root.name} is not working${unverified ? " (unverified: one second-hand report)" : ""}` : undefined,
        unverifiedRoot: unverified ? root!.id : undefined,
      };
    }
    if (down) return { tone: "bad" as const, title: `${down} service${down === 1 ? " is" : "s are"} not working`, sub: "Nothing else is expected to fail." };
    return { tone: "ok" as const, title: "All services OK", sub: "Tap a service to report what you see." };
  }, [scenario, preds, nodeById, corro]);

  // ---- actions ----
  function afterReport(nodeId: NodeId, status: "working" | "struggling" | "failed"): string {
    const name = nodeById.get(nodeId)!.name;
    if (status !== "failed") return `${name} marked ${STATUS_WORD[status]}.`;
    const t = Date.now();
    const pr = computeCascade(scenario, deriveState(scenario, store.events, t), t);
    const atRisk = scenario.nodes
      .filter((n) => n.id !== nodeId && pr[n.id].cause.includes(nodeId) && pr[n.id].status !== "failed" && pr[n.id].failAt !== undefined)
      .sort((a, b) => pr[a.id].failAt! - pr[b.id].failAt!);
    const next = atRisk.find((n) => n.critical) ?? atRisk[0];
    return next
      ? `Because ${name} is not working, ${next.name} may stop in ${fmtAbout(pr[next.id].minutesLeft ?? 0)}.`
      : `${name} marked not working.`;
  }

  /** Watch the dominoes fall: each affected service topples in turn, with a clack and a buzz. */
  function playRipple(nodeId: NodeId, newIds: string[]) {
    rippleTimers.current.forEach(clearTimeout);
    const t = Date.now();
    const order = rippleOrder(scenario, store.events, nodeId, t);
    // the picture just before these events arrived
    const fresh = new Set(newIds);
    const beforeStates = deriveState(scenario, store.events.filter((e) => !fresh.has(e.id)), t);
    setRippleBefore({ states: beforeStates, preds: computeCascade(scenario, beforeStates, t) });
    setRippleStep(-1);
    setRipple(new Map(order.map((id, i) => [id, i])));
    rippleTimers.current = order.map((_, i) =>
      // the row lands in its new state at the bottom of its fall
      setTimeout(() => {
        setRippleStep(i);
        clack(1 - Math.min(i, 8) * 0.05);
        buzz(i === 0 ? 60 : 25);
      }, i * RIPPLE_STEP_MS + 330),
    );
    rippleTimers.current.push(
      setTimeout(() => {
        setRipple(new Map());
        setRippleBefore(null);
      }, order.length * RIPPLE_STEP_MS + 1200),
    );
  }

  /** What a row should show right now, taking a playing ripple into account. */
  function shown(id: NodeId) {
    const i = ripple.get(id);
    if (rippleBefore && i !== undefined && i > rippleStep) return { state: rippleBefore.states[id], pred: rippleBefore.preds[id] };
    return { state: states[id], pred: preds[id] };
  }

  /** This device's next report number (shown on the form and the receipt). */
  function nextNumber() {
    const me = store.identity.deviceId;
    return store.events.filter((e) => e.deviceId === me && (e.kind === "report" || e.kind === "restored")).length + 1;
  }

  /** What the form shows: last report, what it runs on, what stops if it stops. */
  function formContext(nodeId: NodeId): FormContext {
    const node = nodeById.get(nodeId)!;
    const broken: StateMap = { ...states, [nodeId]: { status: "failed", reportedAt: now, confidence: 1 } };
    const after = computeCascade(scenario, broken, now);
    const keepsRunning = scenario.nodes
      .filter((n) => n.id !== nodeId && after[n.id].failAt !== undefined && after[n.id].cause.includes(nodeId))
      .sort((a, b) => after[a.id].failAt! - after[b.id].failAt!)
      .map((n) => ({ id: n.id, name: n.name, sector: n.sector }));
    const st = states[nodeId];
    const me = store.identity.deviceId;
    const lastReport =
      st.reportedAt !== undefined
        ? {
            word: st.restored ? "Fixed" : st.status === "unknown" ? "Not known" : STATUS_WORD[st.status],
            tone: st.restored || st.status === "working" ? "ok" : st.status === "failed" ? "bad" : "warn",
            by: st.byDevice === me ? "You" : store.nameOf(st.byDevice ?? "?"),
            ago: fmtAgo(now - st.reportedAt),
            note: st.note,
          }
        : undefined;
    const entries = buildLog(store.events, store.received).filter((e) => e.nodeId === nodeId);
    if (lastReport && entries[0]?.photo) Object.assign(lastReport, { photo: entries[0].photo });
    const located = entries.find((e) => e.details?.location);
    return {
      corro: corro[nodeId],
      goTarget: located
        ? { name: node.name, sector: node.sector, at: located.details!.location!, hazards: located.details?.hazards, vehicles: located.details?.access }
        : undefined,
      reportCount: entries.length,
      number: nextNumber(),
      deviceName: store.identity.deviceName,
      runsOn: node.dependsOn.map((g) => g.anyOf.flatMap((id) => (nodeById.get(id) ? [{ name: nodeById.get(id)!.name, sector: nodeById.get(id)!.sector }] : []))),
      keepsRunning,
      lastReport,
    };
  }

  /** Direction: ask every nearby device (and the control room) to go and check a service. */
  function askCheck(nodeId: NodeId, note?: string) {
    store.append({ kind: "request", nodeId, ...(note ? { note } : {}) });
    pushToast(`Check request sent for ${nodeById.get(nodeId)!.name}. Nearby devices will see it.`);
  }

  /**
   * The report is filed the moment a status is tapped (nothing is lost if the user stops there).
   * For Problems / Not working the details form then opens by itself; when it closes, the
   * dominoes fall and the receipt banner shows. OK reports need no details.
   */
  function file(nodeId: NodeId, status: "working" | "struggling" | "failed") {
    const f = fileReport(nodeId, status);
    setSelected(null);
    if (status === "working") return completeReport(f);
    setDetails(f);
  }

  /** Close the details form (saved or skipped), then play the ripple and show the receipt. */
  function finishDetails(d?: DetailsInput) {
    if (!details) return;
    setDetails(null);
    completeReport(details, d);
  }

  /** A checked voice report: filed and completed in one go, with what was heard as its details. */
  function fileVoice(r: VoiceReport) {
    setVoice(false);
    completeReport(fileReport(r.nodeId, r.status), { ...(r.details ? { details: r.details } : {}), ...(r.note ? { note: r.note } : {}) });
  }

  /** Step 1 of every report: append it to the log. */
  function fileReport(nodeId: NodeId, status: "working" | "struggling" | "failed"): Filed {
    const prev = states[nodeId];
    const number = nextNumber();
    const ev = store.append({ kind: "report", nodeId, status });
    return { nodeId, status, number, eventId: ev.id, prev };
  }

  /** Step 2: add any details as a fuller copy, then the domino ripple and the receipt. */
  function completeReport(f: Filed, d?: DetailsInput) {
    const { nodeId, status, number, eventId, prev } = f;
    const ids = [eventId];
    const hasAny = !!d && !!(d.note || d.backupRunning !== undefined || d.details || d.photo);
    // Details never edit the log: they add a fuller copy of the same report.
    if (hasAny) ids.push(store.append({ kind: "report", nodeId, status, detailsFor: eventId, ...d }).id);
    if (status === "failed") playRipple(nodeId, ids);
    showBanner(
      `Report No. ${String(number).padStart(4, "0")} filed${hasAny ? " with details" : ""}. ${afterReport(nodeId, status)}`,
      () => undoTo(nodeId, prev),
      eventId,
    );
  }

  function restore(nodeId: NodeId) {
    const prev = states[nodeId];
    const ev = store.append({ kind: "restored", nodeId });
    setSelected(null);
    showBanner(`Report filed. ${nodeById.get(nodeId)!.name} marked fixed.`, () => undoTo(nodeId, prev), ev.id);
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

  function showBanner(text: string, undo?: () => void, eventId?: string) {
    const id = ++seqRef.current;
    setBanner({ id, text, undo, eventId });
    setTimeout(() => setBanner((b) => (b?.id === id ? null : b)), 10_000);
  }

  function demoReset() {
    store.append({ kind: "reset", scenarioId: scenario.id });
    setMenu(false);
    pushToast("Reset: every service OK, on all devices");
  }

  const titlePress = useLongPress(() => setMenu(true));

  // Android fires the tap that closes a pop-up again on whatever is underneath ("ghost tap").
  // Ignore taps on services for a moment after any pop-up closes.
  const overlayOpen = !!(selected || menu || details || log || goTo || showSettings || voice);
  const overlayClosedAt = useRef(0);
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !overlayOpen) overlayClosedAt.current = Date.now();
    wasOpen.current = overlayOpen;
  }, [overlayOpen]);
  const tapService = (id: NodeId) => {
    if (Date.now() - overlayClosedAt.current < TIMING.ghostTapMs) return;
    setSelected(id);
  };
  const me = store.identity.deviceId;
  // Delivery receipts: who has what (peers' hellos, the base station's vector, heartbeats' `seen`).
  const receiptCtx: ReceiptCtx = {
    events: store.events, direct: rt.directVectors(), me, now: Date.now(),
    nameOf: (id) => store.nameOf(id), controlRoom: !!rt.lan.url,
  };
  // only reports since the last demo reset count as new
  const newCount = activeEvents(store.events).filter(
    // a "details" copy belongs to the report it adds to, so it is not a new report
    (e) =>
      (e.kind === "restored" || (e.kind === "report" && !e.detailsFor)) &&
      e.deviceId !== me &&
      (store.received.get(e.id)?.at ?? 0) > seenAt,
  ).length;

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
          <Crest />
          <span className="brand-text">
            <span className="brand-kicker">Civil Resilience · Field Report</span>
            <span className="brand-name">DOMINO</span>
            <span className="brand-sub">{store.identity.deviceName}</span>
          </span>
        </div>
        <button className="reports-btn" onClick={() => { setLog({}); setSeenAt(Date.now()); }} data-testid="reports-btn">
          <ClipboardIcon />
          Reports
          {newCount > 0 && <span className="badge">{newCount} new</span>}
        </button>
        <div className={`conn conn-${connTone}`} data-testid="conn">
          <span className="conn-dot" />
          <span>
            <b data-testid="net">{conn}</b> · <span data-testid="peers">{sharing}</span>
            {baseOk && " · Control room connected"}
          </span>
        </div>
      </header>

      <div className="alert-row">
      <div className={`alert alert-${alert.tone}`} data-testid="alert">
        <div className="alert-label">
          {alert.tone === "ok" ? "Situation" : "Warning"}
          {"unverifiedRoot" in alert && alert.unverifiedRoot && <span className="alert-unverified">Unverified</span>}
        </div>
        <div className="alert-title">{alert.title}</div>
        {alert.sub && <div className="alert-sub">{alert.sub}</div>}
        {"unverifiedRoot" in alert && alert.unverifiedRoot && (
          <button className="btn alert-btn" onClick={() => askCheck(alert.unverifiedRoot!, "confirm or deny")}>
            Ask someone to check
          </button>
        )}
      </div>
        <button className="voice-btn" onClick={() => setVoice(true)} data-testid="voice-btn">
          <span className="voice-btn-icon"><MicIcon size={26} /></span>
          <span className="voice-btn-text">
            <span className="voice-btn-title">Say what you see</span>
            <span className="voice-btn-sub">Speak your report · no internet needed</span>
          </span>
        </button>
      </div>

      <TaskStrip requests={requests} nodeById={nodeById} nameOf={(id) => store.nameOf(id)} me={store.identity.deviceId} now={now} onCheck={(id) => setSelected(id)} />

      <main className="list" data-testid="list">
        {COLUMNS.map((titles) => (
          <div className="col" key={titles.join()}>
            {GROUPS.filter((g) => titles.includes(g.title)).map((g) => {
              const nodes = scenario.nodes.filter((n) => g.sectors.includes(n.sector));
              if (!nodes.length) return null;
              return (
                <section key={g.title} className="group">
                  <h2>{g.title}</h2>
                  {nodes.map((n) => (
                    <ServiceRow key={n.id} node={n} learned={learned[n.id]} {...shown(n.id)} now={now} flash={flash.has(n.id)} rippleIndex={ripple.get(n.id)} corro={corro[n.id]} unverified={unverifiedRoot(n.id)} deviceName={nameOfDevice} nameOf={(id) => nodeById.get(id)?.name ?? id} onTap={() => tapService(n.id)} />
                  ))}
                </section>
              );
            })}
          </div>
        ))}
      </main>

      <footer className="foot">Example town. The services and times shown are made up for this demo.</footer>

      {selected && (
        <ReportSheet
          node={nodeById.get(selected)!}
          learned={learned[selected]}
          state={states[selected]}
          pred={preds[selected]}
          now={now}
          ctx={formContext(selected)}
          nameOf={(id) => nodeById.get(id)?.name ?? id}
          onShowReports={() => { setLog({ onlyNode: selected }); setSelected(null); setSeenAt(Date.now()); }}
          onAskCheck={() => { askCheck(selected); setSelected(null); }}
          onGoThere={(t) => { setGoTo(t); setSelected(null); }}
          deviceName={nameOfDevice}
          onReport={(s) => file(selected, s)}
          onRestored={() => restore(selected)}
          onClose={() => setSelected(null)}
        />
      )}

      {banner && (
        <div className="banner" data-testid="banner">
          <span>{banner.text}</span>
          <span className="banner-note">
            {(() => {
              const ev = banner.eventId ? store.events.find((e) => e.id === banner.eventId) : undefined;
              return ev ? <Receipt ev={ev} ctx={receiptCtx} /> : "Saved. It will be shared with other devices when they are nearby.";
            })()}
          </span>
          <span className="banner-actions">
            {banner.undo && <button className="btn btn-ghost-light" onClick={banner.undo}>Undo</button>}
          </span>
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

      {log && (
        <ReportsLog
          events={store.events}
          received={store.received}
          nodeById={nodeById}
          me={me}
          nameOf={(id) => store.nameOf(id)}
          now={now}
          onlyNode={log.onlyNode}
          onGoThere={(t) => setGoTo(t)}
          receipt={receiptCtx}
          scenario={scenario}
          onCopied={() => pushToast("Copied")}
          onClose={() => { setLog(null); setSeenAt(Date.now()); }}
        />
      )}

      {goTo && <GoThere target={goTo} onClose={() => setGoTo(null)} />}

      {details && (
        <DetailsSheet node={nodeById.get(details.nodeId)!} number={details.number} status={details.status} onSave={finishDetails} onClose={() => finishDetails()} />
      )}

      {voice && (
        <VoiceSheet
          scenario={scenario}
          recognizer={speech}
          number={nextNumber()}
          onFile={fileVoice}
          onChange={(id) => { setVoice(false); setSelected(id); }}
          onClose={() => setVoice(false)}
        />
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

function ClipboardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8 11h8M8 15h8M8 19h5" />
    </svg>
  );
}
