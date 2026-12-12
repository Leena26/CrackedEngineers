import { test } from "node:test";
import assert from "node:assert/strict";
import { SCRIPTS, checkScript, devicesFor, labelReplay, scenario } from "../scripts.js";

test("every script only names nodes that exist in the scenario", () => {
  for (const name of Object.keys(SCRIPTS)) checkScript(name);
});

test("scripts are in time order and start with a reset where needed", () => {
  for (const [name, steps] of Object.entries(SCRIPTS))
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i].at >= steps[i - 1].at, name);
  assert.equal(SCRIPTS.substation[0].event.kind, "reset");
});

test("substation script reports Substation North failed", () => {
  assert.ok(SCRIPTS.substation.some((s) => s.event.nodeId === "substation-north" && s.event.status === "failed"));
});

test("device areas are real nodes; extra devices are generated", () => {
  const ids = new Set(scenario.nodes.map((n) => n.id));
  for (const d of devicesFor(3)) for (const a of d.area) assert.ok(ids.has(a), a);
  assert.equal(devicesFor(5).length, 5);
  assert.equal(new Set(devicesFor(5).map((d) => d.deviceId)).size, 5);
});

test("replay labels reports only", () => {
  assert.equal(labelReplay({ kind: "report", note: "flooded" }, true).note, "REPLAY · flooded");
  assert.equal(labelReplay({ kind: "report" }, true).note, "REPLAY");
  assert.equal(labelReplay({ kind: "report", note: "x" }, false).note, "x");
  assert.equal(labelReplay({ kind: "reset" }, true).note, undefined);
});

test("details script carries source grading, a small photo and a follow-up", () => {
  const reports = SCRIPTS.details.filter((s) => s.event.kind === "report");
  assert.ok(reports.some((s) => s.event.details?.howKnown === "seen"));
  assert.ok(reports.some((s) => s.event.detailsFor === "$prev"));
  for (const s of reports) if (s.event.photo) assert.ok(s.event.photo.startsWith("data:image/") && s.event.photo.length < 20_000);
});
