import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { manchester } from "@domino/scenario";
import { App } from "./App";
import { capacitorKV, type KV } from "./lib/kv";
import { Runtime } from "./lib/runtime";
import { loadIdentity, makeDeviceId, saveIdentity, type Identity } from "./lib/store";
import "@fontsource/oswald/latin-500.css";
import "@fontsource/oswald/latin-700.css";
import "@fontsource/special-elite/latin-400.css";
import "@fontsource/stardos-stencil/latin-700.css";
import "./styles.css";

const SUGGESTIONS = ["Tablet 1 · Substation team", "Tablet 2 · Water team", "Phone 1 · Volunteer", "Phone 2 · Hospital"];

export function Setup({ onDone }: { onDone: (name: string) => void }) {
  const [name, setName] = useState("");
  return (
    <div className="setup">
      <div className="setup-card">
        <div className="setup-kicker">Civil Resilience · Field Report</div>
        <div className="setup-title">DOMINO</div>
        <p className="setup-lead">Name this device so others know who sent a report. No account, no password.</p>
        <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Tablet 1 · Substation team" data-testid="device-name" />
        <div className="extra-row wrap">
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" onClick={() => setName(s)}>{s}</button>
          ))}
        </div>
        <button className="big ok" disabled={!name.trim()} onClick={() => onDone(name.trim())}>Start</button>
      </div>
    </div>
  );
}

export function Root({ kv = capacitorKV }: { kv?: KV }) {
  const [phase, setPhase] = useState<"loading" | "setup" | "ready">("loading");
  const [rt, setRt] = useState<Runtime | null>(null);

  async function boot(id: Identity) {
    const r = new Runtime(kv, id);
    await r.start();
    setRt(r);
    setPhase("ready");
  }

  useEffect(() => {
    loadIdentity(kv).then((id) => (id ? boot(id) : setPhase("setup")));
  }, []);

  if (phase === "loading") return <div className="setup"><div className="setup-title">Domino</div></div>;
  if (phase === "setup")
    return (
      <Setup
        onDone={async (name) => {
          const id = { deviceId: makeDeviceId(), deviceName: name };
          await saveIdentity(kv, id);
          await boot(id);
        }}
      />
    );
  return <App rt={rt!} scenario={manchester} />;
}

/**
 * Laptop testing: in a browser, `?device=2` gives this tab its own storage, so it is a separate device
 * (own identity and log) while still sharing the browser mesh with the other tabs. Ignored on Android.
 */
async function storageForThisTab() {
  const tab = new URLSearchParams(location.search).get("device");
  if (tab && !Capacitor.isNativePlatform()) await Preferences.configure({ group: `DominoDevice-${tab}` });
}

const el = document.getElementById("root");
if (el) {
  // No StrictMode: it would boot the runtime (radio, timers) twice.
  storageForThisTab().finally(() => createRoot(el).render(<Root />));
}
