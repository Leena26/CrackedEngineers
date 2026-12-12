import { useEffect, useMemo, useState } from "react";
import { whatIf, type NodeId } from "@domino/engine";
import { useDominoState, useInternetCheck } from "./data/useDominoState";
import { Graph } from "./components/Graph";
import { ChecksPanel, DevicesPanel, LensPanel, StagesPanel, Timeline, WhatIfPanel } from "./components/Panels";

export type Lens = "overview" | "cascade" | "risk" | "restore";
const LENSES: { id: Lens; label: string }[] = [
  { id: "overview", label: "Overview" },
  { id: "cascade", label: "Cascade" },
  { id: "risk", label: "Risk" },
  { id: "restore", label: "Restore" },
];

const lensFromHash = (): Lens => {
  const h = location.hash.replace("#/", "") as Lens;
  return LENSES.some((l) => l.id === h) ? h : "overview";
};

export default function App() {
  const live = useDominoState();
  // ?break=telecom-exchange,water-pump opens what-if with those broken (shareable what-if link).
  const initialBreak = new URLSearchParams(location.search).get("break")?.split(",").filter(Boolean) ?? [];
  const [whatIfOn, setWhatIfOn] = useState(initialBreak.length > 0);
  const [broken, setBroken] = useState<NodeId[]>(initialBreak);
  // What-if never changes the real state: it only swaps the predictions shown.
  const view = useMemo(
    () => (whatIfOn && broken.length
      ? { ...live, predictions: whatIf(live.scenario, live.state, broken, live.now) }
      : live),
    [live, whatIfOn, broken],
  );
  const exitWhatIf = () => { setWhatIfOn(false); setBroken([]); };
  const internet = useInternetCheck();
  const [lens, setLensState] = useState<Lens>(lensFromHash);
  const [selected, setSelected] = useState<NodeId | null>(null);

  useEffect(() => {
    const on = () => setLensState(lensFromHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const setLens = (l: Lens) => { location.hash = `/${l}`; setLensState(l); };

  // Clicking a node on the overview jumps to the Cascade lens to explain it.
  const select = (id: NodeId | null) => {
    if (whatIfOn) {
      if (id) setBroken((b) => (b.includes(id) ? b.filter((x) => x !== id) : [...b, id]));
      return;
    }
    setSelected(id);
    if (id && lens === "overview") setLens("cascade");
  };

  return (
    <div className="app">
      <header className="top">
        <h1>DOMINO <span>· CONTROL ROOM</span></h1>
        <span className="scenario">{view.scenario.name} · illustrative data</span>
        {view.source === "mock" && <span className="badge mock">MOCK DATA</span>}
        {view.source === "live" && (
          <span className={`badge ${view.connected ? "live" : "down"}`}>
            {view.connected ? "● BASE STATION LINKED" : "○ BASE STATION LOST · retrying"}
          </span>
        )}
        <span className={`badge offline ${internet === "online" ? "warn" : ""}`}>
          {internet === "online" ? "Internet reachable · not used · LAN only"
            : internet === "offline" ? "No internet in use · LAN only" : "Checking network…"}
        </span>
      </header>

      <nav className="lenses">
        {LENSES.map((l) => (
          <button key={l.id} className={lens === l.id ? "on" : ""} onClick={() => setLens(l.id)}>
            {l.label}
          </button>
        ))}
        <button className={`whatif ${whatIfOn ? "on-amber" : ""}`} onClick={() => (whatIfOn ? exitWhatIf() : setWhatIfOn(true))}>
          {whatIfOn ? "What-if: ON · click to exit" : "What-if: OFF"}
        </button>
      </nav>

      <main className={`main ${whatIfOn ? "whatif-mode" : ""}`}>
        <Graph view={view} lens={lens} selected={whatIfOn ? null : selected} onSelect={select} broken={whatIfOn ? broken : []} />
        <aside className="side">
          {whatIfOn ? (
            <WhatIfPanel view={view} real={live.predictions} broken={broken}
              onUnbreak={(id) => setBroken((b) => b.filter((x) => x !== id))} onExit={exitWhatIf} />
          ) : (
            <>
              <ChecksPanel view={view} />
              <LensPanel view={view} lens={lens} selected={selected} onSelect={(id) => setSelected(id)} />
            </>
          )}
        </aside>
      </main>

      <footer className="bottom">
        <DevicesPanel view={view} />
        <Timeline view={view} />
        <StagesPanel view={live} />
      </footer>
    </div>
  );
}
