// Domino base station: LAN only. Serves the built dashboard, POST /sync, WebSocket /live.
// Phase 0: /health + static + /live. /sync uses a TEMPORARY union-by-id until
// @domino/engine's mergeEvents/missingFor land (then swap the two marked functions).
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";

const PORT = Number(process.env.PORT ?? 8080);
const here = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.resolve(here, "../dashboard/dist");
const LOG_FILE = process.env.EVENTS_FILE ?? path.join(here, "events.json"); // tests point this elsewhere

let events = fs.existsSync(LOG_FILE) ? JSON.parse(fs.readFileSync(LOG_FILE, "utf8")) : [];

// TODO(engine): replace with mergeEvents from @domino/engine.
function mergeEventsTemp(a, b) {
  const byId = new Map();
  for (const e of [...a, ...b]) byId.set(e.id, e);
  return [...byId.values()].sort((x, y) => x.ts - y.ts || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}
// TODO(engine): replace with versionVector from @domino/engine.
// Highest UNBROKEN seq per device (a gap means we are still missing something, so ask again).
function versionVectorTemp(events) {
  const seen = new Map();
  for (const e of events) {
    if (!seen.has(e.deviceId)) seen.set(e.deviceId, new Set());
    seen.get(e.deviceId).add(e.seq);
  }
  const v = {};
  for (const [d, s] of seen) { let n = 0; while (s.has(n + 1)) n++; v[d] = n; }
  return v;
}
// TODO(engine): replace with missingFor from @domino/engine.
function missingForTemp(mine, vector = {}) {
  return mine.filter((e) => e.seq > (vector[e.deviceId] ?? 0));
}

function save() {
  fs.writeFileSync(LOG_FILE, JSON.stringify(events, null, 2));
}

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon" };

function cors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
}

function json(res, code, body) {
  cors(res);
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://x");
  if (req.method === "OPTIONS") { cors(res); res.writeHead(204); return res.end(); }

  if (url.pathname === "/health") {
    return json(res, 200, { ok: true, service: "domino-base-station", events: events.length, ts: Date.now() });
  }

  if (url.pathname === "/sync" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 5e6) req.destroy(); });
    req.on("end", () => {
      try {
        const msg = JSON.parse(body || "{}");
        const incoming = Array.isArray(msg.events) ? msg.events : [];
        const reply = missingForTemp(events, msg.vector);
        const before = events.length;
        events = mergeEventsTemp(events, incoming);
        if (events.length !== before) { save(); broadcast(); }
        // LanSyncResponse (packages/engine/src/protocol.ts): the tablet uses `vector` to send only what we lack.
        json(res, 200, { type: "events", vector: versionVectorTemp(events), events: reply });
      } catch (err) {
        json(res, 400, { error: String(err) });
      }
    });
    return;
  }

  // Static dashboard (npm run build -w @domino/dashboard first). SPA fallback to index.html.
  let file = path.join(DIST, decodeURIComponent(url.pathname));
  if (!file.startsWith(DIST)) { res.writeHead(403); return res.end(); }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(DIST, "index.html");
  if (!fs.existsSync(file)) {
    res.writeHead(200, { "content-type": "text/plain" });
    return res.end("Domino base station is up. Dashboard not built yet: npm run build -w @domino/dashboard");
  }
  res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});

const wss = new WebSocketServer({ server, path: "/live" });
function broadcast() {
  const msg = JSON.stringify({ type: "log", events });
  for (const c of wss.clients) if (c.readyState === 1) c.send(msg);
}
wss.on("connection", (ws) => ws.send(JSON.stringify({ type: "log", events })));

server.listen(PORT, "0.0.0.0", () => {
  const ips = [];
  for (const [name, addrs] of Object.entries(os.networkInterfaces()))
    for (const a of addrs ?? []) if (a.family === "IPv4" && !a.internal) ips.push({ name, url: `http://${a.address}:${PORT}` });
  const line = "=".repeat(62);
  console.log(`\n${line}\n  DOMINO BASE STATION  ·  port ${PORT}  ·  ${events.length} events loaded\n${line}`);
  if (!ips.length) console.log("  No network found. Join the phone hotspot, then restart.");
  for (const { name, url } of ips) console.log(`  TABLET CONTROL ROOM ADDRESS:  ${url}      (${name})`);
  console.log(`  Dashboard on this laptop:     http://localhost:${PORT}`);
  console.log(`${line}\n`);
});
