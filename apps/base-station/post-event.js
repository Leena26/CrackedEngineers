// Dev helper: pretend to be a tablet and POST one event to /sync.
//   node apps/base-station/post-event.js substation-north failed
//   node apps/base-station/post-event.js substation-north restored
//   node apps/base-station/post-event.js reset
//   BASE=http://192.168.43.10:8080 node apps/base-station/post-event.js water-pump struggling
// (Dev 3's tools/simulator is the full version; this is the one-liner for quick checks.)

const BASE = process.env.BASE ?? "http://localhost:8080";
const deviceId = process.env.DEVICE ?? "test-cli";
const [nodeOrReset, status = "failed"] = process.argv.slice(2);
if (!nodeOrReset) {
  console.error("usage: node post-event.js <nodeId> [working|struggling|failed|restored] | reset");
  process.exit(1);
}

// Unique seq without local state: milliseconds since epoch is monotonic enough for a CLI.
const seq = Date.now();
const ts = Date.now();
const id = `${deviceId}:${seq}`;
const event =
  nodeOrReset === "reset" ? { kind: "reset", id, deviceId, seq, ts, scenarioId: "manchester-v1" }
  : status === "restored" ? { kind: "restored", id, deviceId, seq, ts, nodeId: nodeOrReset }
  : { kind: "report", id, deviceId, seq, ts, nodeId: nodeOrReset, status };

const res = await fetch(`${BASE}/sync`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ type: "hello", deviceId, deviceName: "Test CLI", vector: { [deviceId]: seq }, events: [event] }),
});
console.log(res.status, JSON.stringify(event));
