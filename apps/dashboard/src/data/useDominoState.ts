import { useEffect, useRef, useState } from "react";
import {
  buildMock, manchester, mockConfidence, mockSpof,
  type DominoEvent, type MockScript, type MockSnapshot, type NodeId, type NodeState, type Prediction,
} from "@domino/mock";

export type DominoView = MockSnapshot & {
  now: number;
  source: "mock" | "live";
  /** live mode only: is the /live WebSocket connected? */
  connected?: boolean;
};

const params = new URLSearchParams(location.search);

/**
 * THE one place components get data from.
 *   ?source=mock (default)  ?mock=healthy|substation
 *   ?source=live            WebSocket /live on this host (or ?base=192.168.x.x:8080)
 */
export function useDominoState(): DominoView {
  const source = params.get("source") === "live" ? "live" : "mock";
  const now = useClock();
  const live = useLiveEvents(source === "live");
  const startedAt = useRef(Date.now() - 5 * 60_000);

  if (source === "live") return { ...analyse(live.events, now), now, source, connected: live.connected };
  const script = (params.get("mock") as MockScript) || "substation";
  return { ...buildMock(script, now, startedAt.current), now, source };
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
        if (msg.type === "log" && Array.isArray(msg.events)) setEvents(msg.events);
      };
      ws.onclose = () => {
        setConnected(false);
        if (!stopped) retry = setTimeout(connect, 2000);
      };
    };
    connect();
    return () => { stopped = true; clearTimeout(retry); ws?.close(); };
  }, [enabled]);

  return { events, connected };
}

/**
 * ENGINE SWAP POINT. When @domino/engine lands, replace the body with:
 *   const state = deriveState(scenario, events, now);
 *   const predictions = computeCascade(scenario, state, now);
 *   const spof = singlePointsOfFailure(scenario);
 *   const restoration = restorationPlan(scenario, state, now);
 *   const silence = inferSilence(scenario, events, now, {});
 * Until then: latest report wins, no cascade predictions (only reported status).
 */
function analyse(events: DominoEvent[], now: number): MockSnapshot {
  const scenario = manchester;
  const sorted = [...events].sort((a, b) => a.ts - b.ts || (a.id < b.id ? -1 : 1));
  const lastReset = sorted.map((e) => e.kind).lastIndexOf("reset");
  const active = sorted.slice(lastReset + 1);

  const state: Record<NodeId, NodeState> = Object.fromEntries(
    scenario.nodes.map((n) => [n.id, { status: "working", confidence: 1 } as NodeState]),
  );
  for (const e of active) {
    if (e.kind === "report")
      state[e.nodeId] = { status: e.status, reportedAt: e.ts, byDevice: e.deviceId, confidence: mockConfidence(now - e.ts) };
    if (e.kind === "restored")
      state[e.nodeId] = { status: "working", reportedAt: e.ts, byDevice: e.deviceId, confidence: mockConfidence(now - e.ts) };
  }

  const predictions: Record<NodeId, Prediction> = Object.fromEntries(
    scenario.nodes.map((n) => {
      const s = state[n.id];
      const p: Prediction = { status: s.status, cause: s.status === "failed" ? [n.id] : [], inferred: false };
      if (s.status === "failed") p.failAt = s.reportedAt;
      return [n.id, p];
    }),
  );

  return {
    scenario, events: sorted, state, predictions, spof: mockSpof,
    restoration: [], silence: [], predictionsAfterFix: predictions,
  };
}
