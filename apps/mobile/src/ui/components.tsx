import { useEffect, useRef, useState } from "react";
import type { NodeState, Prediction, ServiceNode } from "@domino/engine";
import { plainStatus, STATUS_WORD } from "./format";
import { SectorIcon, StatusGlyph } from "./icons";

export const QUICK_NOTES = ["Flooded", "No fuel", "Smoke seen", "Road blocked", "No staff", "Generator on"];

// ---------- One service, one row ----------

export function ServiceRow(props: {
  node: ServiceNode;
  state: NodeState;
  pred: Prediction;
  now: number;
  flash: boolean;
  /** Position in a playing domino ripple, if any. */
  rippleIndex?: number;
  nameOf: (id: string) => string;
  onTap: () => void;
}) {
  const s = plainStatus(props.state, props.pred, props.now, props.nameOf, props.node.bufferLabel);
  return (
    <button
      className={`row-item tone-${s.tone} ${props.flash ? "flash" : ""} ${props.rippleIndex !== undefined ? "topple" : ""}`}
      style={props.rippleIndex !== undefined ? ({ "--i": props.rippleIndex } as React.CSSProperties) : undefined}
      onClick={props.onTap}
      data-testid={`tile-${props.node.id}`}
      aria-label={`${props.node.name}: ${s.word}`}
    >
      <span className="row-icon">
        <SectorIcon sector={props.node.sector} />
      </span>
      <span className="row-text">
        <span className="row-name">{props.node.name}</span>
        {s.detail && <span className={`row-hint ${s.urgent ? "urgent" : ""}`}>{s.detail}</span>}
      </span>
      <span className="row-status">
        <StatusGlyph tone={s.tone} />
        {s.word}
      </span>
    </button>
  );
}

// ---------- Header crest (generic, not a real insignia) ----------

export function Crest({ size = 54 }: { size?: number }) {
  return (
    <svg className="crest" width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <circle cx="32" cy="32" r="30" fill="var(--ink)" />
      <circle cx="32" cy="32" r="26" fill="none" stroke="var(--paper)" strokeWidth="1.5" />
      <circle cx="32" cy="32" r="22.5" fill="none" stroke="var(--paper)" strokeWidth="0.75" strokeDasharray="2 2" />
      {/* three falling dominoes */}
      <g fill="var(--paper)">
        <rect x="17" y="22" width="7" height="20" rx="1.2" />
        <rect x="28" y="22" width="7" height="20" rx="1.2" transform="rotate(18 31.5 42)" />
        <rect x="40" y="27" width="7" height="20" rx="1.2" transform="rotate(62 43.5 47)" />
      </g>
      <g fill="var(--ink)">
        <circle cx="20.5" cy="27" r="1.2" />
        <circle cx="20.5" cy="37" r="1.2" />
      </g>
      <rect x="12" y="46" width="40" height="2" fill="var(--signal)" />
    </svg>
  );
}

// ---------- Report sheet ----------

export function ReportSheet(props: {
  node: ServiceNode;
  state: NodeState;
  pred: Prediction;
  now: number;
  onReport: (status: "working" | "struggling" | "failed", backupRunning: boolean | undefined, note: string | undefined) => void;
  onRestored: () => void;
  onClose: () => void;
}) {
  const [backup, setBackup] = useState<boolean | undefined>(undefined);
  const [note, setNote] = useState<string | undefined>(undefined);
  const s = plainStatus(props.state, props.pred, props.now);
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Report ${props.node.name}`}>
        <div className="sheet-head">
          <span className="sheet-icon">
            <SectorIcon sector={props.node.sector} size={30} />
          </span>
          <div className="sheet-titles">
            <div className="sheet-title">{props.node.name}</div>
            <div className="sheet-sub">
              Last known: <b className={`txt-${s.tone}`}>{s.word}</b>
            </div>
          </div>
          <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
        </div>
        <div className="sheet-question">What do you see?</div>
        <div className="big-buttons">
          <button className="big ok" onClick={() => props.onReport("working", backup, note)}>
            <StatusGlyph tone="ok" size={34} />
            {STATUS_WORD.working}
          </button>
          <button className="big warn" onClick={() => props.onReport("struggling", backup, note)}>
            <StatusGlyph tone="warn" size={34} />
            {STATUS_WORD.struggling}
          </button>
          <button className="big bad" onClick={() => props.onReport("failed", backup, note)}>
            <StatusGlyph tone="bad" size={34} />
            {STATUS_WORD.failed}
          </button>
        </div>
        <div className="extras">
          {props.node.bufferMinutes > 0 && (
            <div className="extra-row">
              <span>Is the {props.node.bufferLabel ?? "backup"} running?</span>
              <button className={`chip ${backup === true ? "on" : ""}`} onClick={() => setBackup(backup === true ? undefined : true)}>Yes</button>
              <button className={`chip ${backup === false ? "on" : ""}`} onClick={() => setBackup(backup === false ? undefined : false)}>No</button>
            </div>
          )}
          <div className="extra-row wrap">
            <span>Add a note</span>
            {QUICK_NOTES.map((q) => (
              <button key={q} className={`chip ${note === q ? "on" : ""}`} onClick={() => setNote(note === q ? undefined : q)}>{q}</button>
            ))}
          </div>
          {(props.state.status === "failed" || props.state.status === "struggling") && (
            <button className="restore" onClick={props.onRestored}>It's been fixed</button>
          )}
        </div>
      </div>
    </div>
  );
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
