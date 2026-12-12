import { useEffect, useRef, useState } from "react";
import type { NodeState, Prediction, Scenario, ServiceNode } from "@domino/engine";
import { describe, fmtAgo, fmtCountdown, fmtDuration } from "./format";

export const QUICK_NOTES = ["Flooded", "No fuel", "Smoke seen", "Road blocked", "No staff", "Generator on"];

// ---------- Tiles ----------

export function Tile(props: {
  node: ServiceNode;
  state: NodeState;
  pred: Prediction;
  now: number;
  reporterName?: string;
  flash: boolean;
  whatIf: boolean;
  onTap: () => void;
}) {
  const { node, state, pred, now } = props;
  const d = describe(state, pred);
  let detail: string;
  if (pred.failAt !== undefined && pred.status !== "failed") {
    detail = `Fails in ${fmtCountdown(pred.failAt - now)}${node.bufferLabel ? ` · on ${node.bufferLabel}` : ""}`;
  } else if (state.reportedAt !== undefined) {
    detail = `Reported ${fmtAgo(now - state.reportedAt)}${props.reporterName ? ` · ${props.reporterName}` : ""}`;
  } else if (pred.status === "failed" && pred.cause.length > 1) {
    detail = "Lost its supply";
  } else {
    detail = "No reports yet";
  }
  return (
    <button
      className={`tile tone-${d.tone} ${d.stale ? "stale" : ""} ${props.flash ? "flash" : ""} ${pred.inferred ? "inferred" : ""}`}
      onClick={props.onTap}
      data-testid={`tile-${node.id}`}
      aria-label={`${node.name}: ${d.word}`}
    >
      <div className="tile-top">
        <span className="tile-name">{node.name}</span>
        <span className="tile-dot" />
      </div>
      <div className="tile-word">{d.word}</div>
      <div className="tile-detail">{detail}</div>
      {d.stale && <div className="tile-stale">Old report, please check</div>}
      {pred.inferred && <div className="tile-stale">{props.whatIf ? "What-if" : "Inferred"}</div>}
    </button>
  );
}

// ---------- Map ----------

export function MapView(props: {
  scenario: Scenario;
  states: Record<string, NodeState>;
  preds: Record<string, Prediction>;
  flash: Set<string>;
  onTap: (id: string) => void;
}) {
  const { scenario, states, preds } = props;
  const byId = new Map(scenario.nodes.map((n) => [n.id, n]));
  const W = 1000, H = 1000, PAD = 70;
  const pos = (n: ServiceNode) => ({ x: PAD + (n.position.x / 1000) * (W - 2 * PAD), y: PAD + (n.position.y / 1000) * (H - 2 * PAD) });
  return (
    <svg className="map" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
      <defs>
        <marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#4f6b55" />
        </marker>
        <pattern id="grid" width="50" height="50" patternUnits="userSpaceOnUse">
          <path d="M 50 0 L 0 0 0 50" fill="none" stroke="#14241a" strokeWidth="1" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#grid)" />
      {scenario.nodes.flatMap((n) =>
        n.dependsOn.flatMap((g, gi) =>
          g.anyOf.map((dep) => {
            const from = byId.get(dep);
            if (!from) return null;
            const a = pos(from), b = pos(n);
            const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
            const r = 34;
            const x1 = a.x + ((b.x - a.x) / len) * r, y1 = a.y + ((b.y - a.y) / len) * r;
            const x2 = b.x - ((b.x - a.x) / len) * (r + 4), y2 = b.y - ((b.y - a.y) / len) * (r + 4);
            const lost = preds[dep]?.status === "failed";
            return (
              <line
                key={`${n.id}-${gi}-${dep}`}
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={lost ? "#ff4d3d" : "#4f6b55"}
                strokeWidth={lost ? 4 : 3}
                strokeDasharray={g.anyOf.length > 1 ? "10 8" : undefined}
                markerEnd="url(#arrow)"
              />
            );
          }),
        ),
      )}
      {scenario.nodes.map((n) => {
        const p = pos(n);
        const d = describe(states[n.id], preds[n.id]);
        return (
          <g key={n.id} className={`map-node tone-${d.tone} ${props.flash.has(n.id) ? "flash" : ""}`} onClick={() => props.onTap(n.id)} data-testid={`map-${n.id}`}>
            <circle cx={p.x} cy={p.y} r={34} className="map-circle" opacity={d.stale ? 0.45 : 1} />
            <text x={p.x} y={p.y + 62} textAnchor="middle" className="map-label">{n.name}</text>
            {preds[n.id].failAt !== undefined && preds[n.id].status !== "failed" && (
              <text x={p.x} y={p.y + 8} textAnchor="middle" className="map-count">{fmtDuration(preds[n.id].minutesLeft ?? 0)}</text>
            )}
            {preds[n.id].status === "failed" && (
              <text x={p.x} y={p.y + 10} textAnchor="middle" className="map-count">✕</text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

// ---------- Report sheet ----------

export function ReportSheet(props: {
  node: ServiceNode;
  state: NodeState;
  pred: Prediction;
  onReport: (status: "working" | "struggling" | "failed", backupRunning: boolean | undefined, note: string | undefined) => void;
  onRestored: () => void;
  onClose: () => void;
}) {
  const [backup, setBackup] = useState<boolean | undefined>(undefined);
  const [note, setNote] = useState<string | undefined>(undefined);
  const d = describe(props.state, props.pred);
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Report ${props.node.name}`}>
        <div className="sheet-head">
          <div>
            <div className="sheet-title">{props.node.name}</div>
            <div className="sheet-sub">Now: <b className={`txt-${d.tone}`}>{d.word}</b> · What do you see?</div>
          </div>
          <button className="btn-ghost" onClick={props.onClose}>Close</button>
        </div>
        <div className="big-buttons">
          <button className="big green" onClick={() => props.onReport("working", backup, note)}>Working</button>
          <button className="big amber" onClick={() => props.onReport("struggling", backup, note)}>Struggling</button>
          <button className="big red" onClick={() => props.onReport("failed", backup, note)}>Failed</button>
        </div>
        <div className="extras">
          {props.node.bufferMinutes > 0 && (
            <div className="extra-row">
              <span>{props.node.bufferLabel ? `${cap(props.node.bufferLabel)} running?` : "Backup running?"}</span>
              <button className={`chip ${backup === true ? "on" : ""}`} onClick={() => setBackup(backup === true ? undefined : true)}>Yes</button>
              <button className={`chip ${backup === false ? "on" : ""}`} onClick={() => setBackup(backup === false ? undefined : false)}>No</button>
            </div>
          )}
          <div className="extra-row wrap">
            <span>Note (optional)</span>
            {QUICK_NOTES.map((q) => (
              <button key={q} className={`chip ${note === q ? "on" : ""}`} onClick={() => setNote(note === q ? undefined : q)}>{q}</button>
            ))}
          </div>
          {(props.state.status === "failed" || props.state.status === "struggling") && (
            <button className="restore" onClick={props.onRestored}>✓ Repaired / restored</button>
          )}
        </div>
      </div>
    </div>
  );
}

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------- Long press ----------

export function useLongPress(onLong: () => void, ms = 1200) {
  const t = useRef<ReturnType<typeof setTimeout>>();
  const clear = () => clearTimeout(t.current);
  useEffect(() => clear, []);
  return {
    onPointerDown: () => {
      clear();
      t.current = setTimeout(onLong, ms);
    },
    onPointerUp: clear,
    onPointerLeave: clear,
    onPointerCancel: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}
