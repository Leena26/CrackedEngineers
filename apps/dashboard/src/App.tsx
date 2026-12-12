import { useEffect, useState } from "react";
import type { NodeId } from "@domino/engine";
import { useDominoState, useInternetCheck } from "./data/useDominoState";
import { Graph } from "./components/Graph";
import { DevicesPanel, LensPanel, StagesPanel, Timeline } from "./components/Panels";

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
  const view = useDominoState();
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
        <button className="whatif" disabled title="Phase 3">What-if: OFF</button>
      </nav>

      <main className="main">
        <Graph view={view} lens={lens} selected={selected} onSelect={select} />
        <aside className="side">
          <LensPanel view={view} lens={lens} selected={selected} onSelect={(id) => setSelected(id)} />
        </aside>
      </main>

      <footer className="bottom">
        <DevicesPanel view={view} />
        <Timeline view={view} />
        <StagesPanel />
      </footer>
    </div>
  );
}
