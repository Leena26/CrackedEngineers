import { useEffect, useMemo, useState } from "react";
import { whatIf, type NodeId } from "@domino/engine";
import { useDominoState, useInternetCheck } from "./data/useDominoState";
import { isReplay } from "./data/reports";
import { Graph } from "./components/Graph";
import { Crest } from "./components/Crest";
import { ChecksPanel, SitrepModal, DevicesBadge, LatestReports, LensPanel, StagesStrip, WhatIfPanel } from "./components/Panels";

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
  const [lens, setLensState] = useState<Lens>(lensFromHash);
  // Restore lens Before / After: show the map as if the top repair were done now.
  const [after, setAfter] = useState(new URLSearchParams(location.search).has("after"));
  const view = useMemo(
    () => (whatIfOn && broken.length
      ? { ...live, predictions: whatIf(live.scenario, live.state, broken, live.now) }
      : lens === "restore" && after ? { ...live, predictions: live.predictionsAfterFix } : live),
    [live, whatIfOn, broken, lens, after],
  );
  const replay = isReplay(live.events);
  const [sitrep, setSitrep] = useState(false);
  const exitWhatIf = () => { setWhatIfOn(false); setBroken([]); };
  const internet = useInternetCheck();
  // ?select=water-tower opens with that service selected (shareable link, screenshots).
  const [selected, setSelected] = useState<NodeId | null>(new URLSearchParams(location.search).get("select"));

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
        <Crest size={54} />
        <div className="brand">
          <span className="brand-kicker">Civil Resilience · Control Room</span>
          <span className="brand-name">DOMINO</span>
          <span className="scenario">{view.scenario.name} · illustrative data</span>
        </div>
        <div className="badges">
          <DevicesBadge view={live} />
          <button className="badge sitrep" onClick={() => setSitrep(true)}>SITREP</button>
          {replay && <span className="badge replay">▶ REPLAY · recorded scenario</span>}
          {view.source === "mock" && <span className="badge mock">Mock data</span>}
          {view.source === "live" && (
            <span className={`badge ${view.connected ? "live" : "down"}`}>
              {view.connected ? "Base station linked" : "Base station lost · retrying"}
            </span>
          )}
          <span className={`badge offline ${internet === "online" ? "alert" : ""}`}>
            {internet === "online" ? "Internet reachable · not used" : internet === "offline" ? "No internet in use · LAN only" : "Checking network…"}
          </span>
        </div>
      </header>

      <nav className="lenses">
        {LENSES.map((l) => (
          <button key={l.id} className={lens === l.id ? "on" : ""} onClick={() => setLens(l.id)}>
            {l.label}
          </button>
        ))}
        <StagesStrip view={live} />
        <button className={`whatif ${whatIfOn ? "on-amber" : ""}`} onClick={() => (whatIfOn ? exitWhatIf() : setWhatIfOn(true))}>
          {whatIfOn ? "What-if on · exit" : "What-if"}
        </button>
      </nav>

      <main className={`main ${whatIfOn ? "whatif-mode" : ""}`}>
        <Graph view={view} lens={lens} selected={whatIfOn ? null : selected} onSelect={select} broken={whatIfOn ? broken : []} />
        <aside className="side">
          <div className="side-main">
            {whatIfOn ? (
              <WhatIfPanel view={view} real={live.predictions} broken={broken}
                onUnbreak={(id) => setBroken((b) => b.filter((x) => x !== id))} onExit={exitWhatIf} />
            ) : (
              <>
              <ChecksPanel view={view} />
              <LensPanel view={view} real={live} lens={lens} selected={selected} after={after} setAfter={setAfter}
                onSelect={(id) => { setSelected(id); if (lens === "overview") setLens("cascade"); }}
                onFix={(id) => { setSelected(id); setLens("restore"); }} />
              </>
            )}
          </div>
          <LatestReports view={live} />
        </aside>
      </main>
      {sitrep && <SitrepModal view={live} onClose={() => setSitrep(false)} />}
    </div>
  );
}
