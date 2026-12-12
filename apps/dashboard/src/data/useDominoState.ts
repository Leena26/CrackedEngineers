import { useEffect, useMemo, useRef, useState } from "react";
import {
  applyLearning, computeCascade, deriveState, learnBuffers, inferSilence, restorationPlan, singlePointsOfFailure, stateAfterRepair,
  type DominoEvent, type Learned, type NodeId, type NodeState, type Prediction, type RestorationEntry, type Scenario,
  type SilenceEntry, type SpofEntry,
} from "@domino/engine";
import { manchester } from "@domino/scenario";
import { buildMock, type MockScript } from "@domino/mock";

/** Everything the UI renders. Same shape whether it came from the engine or the mock. */
export interface DominoSnapshot {
  scenario: Scenario;
  events: DominoEvent[];
  state: Record<NodeId, NodeState>;
  predictions: Record<NodeId, Prediction>;
  spof: SpofEntry[];
  restoration: RestorationEntry[];
  silence: SilenceEntry[];
  /** Predictions if the top restoration item were repaired now (before/after view). */
  predictionsAfterFix: Record<NodeId, Prediction>;
  /** Backup times learned from the field (live only); `scenario` already uses them. */
  learned?: Record<NodeId, Learned>;
}

export type DominoView = DominoSnapshot & {
  now: number;
  source: "mock" | "live";
  /** live mode only: is the /live WebSocket connected? */
  connected?: boolean;
  /** When the last /live message arrived (drives the Processing/Dissemination lights). */
  lastMessageAt?: number;
};

const params = new URLSearchParams(location.search);

/** Silence threshold. 3 min per plan; ?silence=30 (seconds) for the demo, and say so. */
const SILENCE_MS = Number(params.get("silence") ?? 180) * 1000;

/**
 * THE one place components get data from.
 *   default / ?source=live  WebSocket /live on this host (or ?base=192.168.x.x:8080) + real engine
 *   ?source=mock            canned data, no base station needed  (?mock=healthy|substation)
 */
export function useDominoState(): DominoView {
  const source = params.get("source") === "mock" ? "mock" : "live";
  const now = useClock();
  const live = useLiveEvents(source === "live");
  const startedAt = useRef(Date.now() - 5 * 60_000);
  const spof = useMemo(() => singlePointsOfFailure(manchester), []);

  if (source === "mock") {
    const script = (params.get("mock") as MockScript) || "substation";
    return { ...buildMock(script, now, startedAt.current), now, source };
  }
  return {
    ...analyse(manchester, live.events, now, spof),
    now, source, connected: live.connected, lastMessageAt: live.lastMessageAt,
  };
}

/**
 * Run the shared engine over the event log. ~13 nodes, so recomputing every second is cheap.
 * Predictions use backup times learned from the field (same as the tablets).
 */
export function analyse(baseScenario: Scenario, events: DominoEvent[], now: number, spof: SpofEntry[]): DominoSnapshot {
  const learned = learnBuffers(baseScenario, events, now);
  const scenario = applyLearning(baseScenario, learned);
  const state = deriveState(scenario, events, now);
  const predictions = computeCascade(scenario, state, now);
  const restoration = restorationPlan(scenario, state, now);
  const silence = inferSilence(scenario, events, now, { thresholdMs: SILENCE_MS });
  const top = restoration[0];
  const predictionsAfterFix = top
    ? computeCascade(scenario, stateAfterRepair(scenario, state, top.nodeId, now), now)
    : predictions;
  return { scenario, events, state, predictions, spof, restoration, silence, predictionsAfterFix, learned };
}

function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

/** Subscribes to the base station's /live socket; auto-reconnects every 2 s. */
function useLiveEvents(enabled: boolean) {
  const [events, setEvents] = useState<DominoEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [lastMessageAt, setLastMessageAt] = useState<number>();

  useEffect(() => {
    if (!enabled) return;
    const base = params.get("base") ?? location.host;
    const proto = location.protocol === "https:" ? "wss" : "ws";
    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout>;
    let stopped = false;

    const connect = () => {
      ws = new WebSocket(`${proto}://${base}/live`);
      ws.onopen = () => setConnected(true);
      ws.onmessage = (m) => {
        const msg = JSON.parse(m.data);
        if (msg.type === "log" && Array.isArray(msg.events)) {
          setEvents(msg.events);
          setLastMessageAt(Date.now());
        }
      };
      ws.onclose = () => {
        setConnected(false);
        if (!stopped) retry = setTimeout(connect, 2000);
      };
    };
    connect();
    return () => { stopped = true; clearTimeout(retry); ws?.close(); };
  }, [enabled]);

  return { events, connected, lastMessageAt };
}

/**
 * "No internet in use" must be true, not decoration (plan.md Phase 2):
 * navigator.onLine plus a probe to an outside URL every 30 s.
 * Returns "offline" (good for the demo), "online" (internet reachable, though we don't use it) or "checking".
 */
export function useInternetCheck(): "offline" | "online" | "checking" {
  const [status, setStatus] = useState<"offline" | "online" | "checking">("checking");
  useEffect(() => {
    let alive = true;
    const probe = async () => {
      if (!navigator.onLine) { if (alive) setStatus("offline"); return; }
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 3000);
      try {
        await fetch("https://www.gstatic.com/generate_204", { mode: "no-cors", cache: "no-store", signal: ctrl.signal });
        if (alive) setStatus("online");
      } catch {
        if (alive) setStatus("offline");
      } finally {
        clearTimeout(t);
      }
    };
    probe();
    const i = setInterval(probe, 30_000);
    window.addEventListener("online", probe);
    window.addEventListener("offline", probe);
    return () => { alive = false; clearInterval(i); window.removeEventListener("online", probe); window.removeEventListener("offline", probe); };
  }, []);
  return status;
}
