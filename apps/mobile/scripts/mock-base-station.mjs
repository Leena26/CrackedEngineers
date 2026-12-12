#!/usr/bin/env node
// TEST-ONLY stand-in for Dev 2's base station (apps/base-station). Implements the
// POST /sync contract from packages/engine/src/protocol.ts so the tablet's LAN
// transport can be tested before the real server exists.
//
//   node scripts/mock-base-station.mjs [port]
//   adb reverse tcp:8787 tcp:8787      # tablet can then use http://localhost:8787
//
// Extra test endpoints:
//   GET  /events                     -> full merged log
//   POST /inject {deviceId,deviceName,nodeId,status}  -> pretend another device reported

import http from "node:http";

const port = Number(process.argv[2] ?? 8787);
let log = [];

const cmp = (a, b) => a.ts - b.ts || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
function merge(a, b) {
  const m = new Map();
  for (const e of [...a, ...b]) if (e && typeof e.id === "string" && !m.has(e.id)) m.set(e.id, e);
  return [...m.values()].sort(cmp);
}
function vector(events) {
  const seen = new Map();
  for (const e of events) (seen.get(e.deviceId) ?? seen.set(e.deviceId, new Set()).get(e.deviceId)).add(e.seq);
  const v = {};
  for (const [d, s] of seen) {
    let n = 0;
    while (s.has(n + 1)) n++;
    v[d] = n;
  }
  return v;
}
const missingFor = (events, v) => events.filter((e) => e.seq > (v[e.deviceId] ?? 0));

function body(req) {
  return new Promise((res) => {
    let d = "";
    req.on("data", (c) => (d += c));
    req.on("end", () => {
      try {
        res(JSON.parse(d || "{}"));
      } catch {
        res({});
      }
    });
  });
}

http
  .createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Content-Type", "application/json");
    if (req.method === "OPTIONS") return res.end();
    if (req.method === "POST" && req.url === "/sync") {
      const r = await body(req);
      const before = log.length;
      log = merge(log, Array.isArray(r.events) ? r.events : []);
      const out = { vector: vector(log), events: missingFor(log, r.vector ?? {}) };
      console.log(`sync from ${r.deviceName ?? "?"}: +${log.length - before} in, ${out.events.length} out, total ${log.length}`);
      return res.end(JSON.stringify(out));
    }
    if (req.method === "GET" && req.url === "/events") return res.end(JSON.stringify(log));
    if (req.method === "POST" && req.url === "/inject") {
      const r = await body(req);
      const deviceId = r.deviceId ?? "phone-sim";
      const seq = (vector(log)[deviceId] ?? 0) + 1;
      const ts = Date.now();
      const evs = [];
      if (seq === 1) evs.push({ kind: "heartbeat", id: `${deviceId}:1`, deviceId, seq: 1, ts, deviceName: r.deviceName ?? "Phone 1" });
      const s2 = evs.length ? seq + 1 : seq;
      if (r.kind === "reset") evs.push({ kind: "reset", id: `${deviceId}:${s2}`, deviceId, seq: s2, ts: ts + 1, scenarioId: "manchester-v1" });
      else if (r.nodeId) evs.push({ kind: "report", id: `${deviceId}:${s2}`, deviceId, seq: s2, ts: ts + 1, nodeId: r.nodeId, status: r.status ?? "failed" });
      log = merge(log, evs);
      return res.end(JSON.stringify(evs));
    }
    if (req.url === "/health") return res.end(JSON.stringify({ ok: true, events: log.length }));
    res.statusCode = 404;
    res.end("{}");
  })
  .listen(port, () => console.log(`mock base station on :${port}`));
