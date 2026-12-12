import { useEffect, useRef, useState } from "react";
import { buildMock, type MockScript, type MockSnapshot } from "@domino/mock";

export type DominoView = MockSnapshot & { now: number; source: "mock" | "live" };

/**
 * THE one place components get data from.
 * Phase 0/1: mock data (?mock=healthy or ?mock=substation, default substation).
 * Phase 2: replace the body with WebSocket /live + engine (deriveState/computeCascade/...).
 */
export function useDominoState(): DominoView {
  const script = (new URLSearchParams(location.search).get("mock") as MockScript) || "substation";
  const startedAt = useRef(Date.now() - 5 * 60_000);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  return { ...buildMock(script, now, startedAt.current), now, source: "mock" };
}
