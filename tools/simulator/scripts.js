// Scripted scenarios for the simulator. Pure: no network, no clock. Tested in test/scripts.test.js.
import fs from "node:fs";

export const scenario = JSON.parse(
  fs.readFileSync(new URL("../../packages/scenario/manchester.json", import.meta.url), "utf8"),
);

/** The demo's field teams. Same ids/areas as packages/mock so mock and live agree. */
export const DEVICES = [
  { deviceId: "tablet-1", deviceName: "Tablet 1, Substation team", area: ["substation-north", "substation-south"] },
  { deviceId: "phone-1", deviceName: "Phone 1, Water team", area: ["water-pump", "water-tower"] },
  { deviceId: "tablet-2", deviceName: "Tablet 2, Transport team", area: ["road-bridge", "traffic-control", "fuel-depot"] },
];

export function devicesFor(n) {
  const out = DEVICES.slice(0, Math.max(1, n));
  for (let i = DEVICES.length; i < n; i++)
    out.push({ deviceId: `sim-${i + 1}`, deviceName: `Sim device ${i + 1}`, area: [] });
  return out;
}

/**
 * Steps: { at: seconds from start, device: index into DEVICES, event: partial event }.
 * `device` is folded onto the devices actually running (index % n).
 */
export const SCRIPTS = {
  // Storm floods Substation North; teams report what they see over ~40 s.
  substation: [
    { at: 0, device: 0, event: { kind: "reset" } },
    { at: 3, device: 0, event: { kind: "report", nodeId: "substation-north", status: "failed", note: "flooded" } },
    { at: 8, device: 0, event: { kind: "report", nodeId: "telecom-exchange", status: "struggling", backupRunning: true, note: "on battery" } },
    { at: 13, device: 1, event: { kind: "report", nodeId: "water-pump", status: "failed", note: "no power" } },
    { at: 18, device: 1, event: { kind: "report", nodeId: "water-tower", status: "struggling", backupRunning: true, note: "running on tank" } },
    { at: 24, device: 2, event: { kind: "report", nodeId: "traffic-control", status: "struggling", backupRunning: true, note: "on UPS" } },
    { at: 30, device: 2, event: { kind: "report", nodeId: "road-bridge", status: "failed", note: "stuck down" } },
    { at: 36, device: 1, event: { kind: "report", nodeId: "hospital", status: "working", note: "on mains, generator ready" } },
  ],
  // Everyone green: clean slate for the start of the demo.
  healthy: [{ at: 0, device: 0, event: { kind: "reset" } }],
  // Substation North comes back (for the restoration part of the demo).
  restore: [{ at: 0, device: 0, event: { kind: "restored", nodeId: "substation-north" } }],
};

/** Label a partial event for a replay. Contract has no replay field, so it goes in `note`. */
export function labelReplay(event, replay) {
  if (!replay || event.kind !== "report") return event;
  return { ...event, note: event.note ? `REPLAY · ${event.note}` : "REPLAY" };
}

/** Throws if a script names a node that is not in the scenario. */
export function checkScript(name) {
  const ids = new Set(scenario.nodes.map((n) => n.id));
  const steps = SCRIPTS[name];
  if (!steps) throw new Error(`unknown script "${name}" (have: ${Object.keys(SCRIPTS).join(", ")})`);
  for (const s of steps) if (s.event.nodeId && !ids.has(s.event.nodeId)) throw new Error(`${name}: unknown node ${s.event.nodeId}`);
  return steps;
}
