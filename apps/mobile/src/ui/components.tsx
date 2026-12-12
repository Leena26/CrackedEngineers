import { useEffect, useRef, useState } from "react";
import type { NodeState, Prediction, ServiceNode } from "@domino/engine";
import { fmtAbout, plainStatus, STATUS_WORD } from "./format";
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

// ---------- Report form (Form CD-1) ----------

/** Timings, exported so tests can switch the stamp delay off. */
export const TIMING = { stampMs: 700 };

export interface FormContext {
  /** Report number this filing will get, e.g. 42 */
  number: number;
  deviceName: string;
  /** "Substation North, Water Tower" style list of what it runs on */
  runsOn: { name: string; sector: ServiceNode["sector"] }[][];
  /** Services that would eventually stop if this one stops, soonest first */
  keepsRunning: { id: string; name: string; sector: ServiceNode["sector"] }[];
  lastReport?: { word: string; tone: string; by: string; ago: string; note?: string };
}

type Status3 = "working" | "struggling" | "failed";
const STAMP_TEXT: Record<Status3, string> = { working: "OK", struggling: "Problems", failed: "Not working" };

export function ReportSheet(props: {
  node: ServiceNode;
  state: NodeState;
  pred: Prediction;
  now: number;
  ctx: FormContext;
  onReport: (status: Status3) => void;
  onRestored: () => void;
  onClose: () => void;
}) {
  const [filed, setFiled] = useState<Status3 | "fixed" | null>(null);
  const { node, ctx } = props;
  const s = plainStatus(props.state, props.pred, props.now, undefined, node.bufferLabel);
  const time = new Date(props.now).toTimeString().slice(0, 5);

  function send(st: Status3 | "fixed") {
    if (filed) return;
    const go = () => (st === "fixed" ? props.onRestored() : props.onReport(st));
    if (TIMING.stampMs <= 0) return go();
    setFiled(st);
    setTimeout(go, TIMING.stampMs);
  }

  const shown = ctx.keepsRunning.slice(0, 4);
  const more = ctx.keepsRunning.length - shown.length;

  return (
    <div className="sheet-backdrop" onClick={() => !filed && props.onClose()}>
      <div className={`sheet form ${filed ? "is-filed" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label={`Report ${node.name}`}>
        <div className="form-strip">
          <span>Form CD-1 · Field report</span>
          <span>No. {String(ctx.number).padStart(4, "0")}</span>
        </div>

        <div className="sheet-head">
          <span className="sheet-icon">
            <SectorIcon sector={node.sector} size={30} />
          </span>
          <div className="sheet-titles">
            <div className="sheet-title">{node.name}</div>
            <div className="form-typed">
              Filed by {ctx.deviceName} · {time} · No internet needed
            </div>
          </div>
          <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
        </div>

        <div className="form-fields">
          <div className="field-box" data-testid="ctx-last">
            <div className="field-label">Last report</div>
            {ctx.lastReport ? (
              <>
                <div className={`field-value txt-${ctx.lastReport.tone}`}>{ctx.lastReport.word}</div>
                <div className="field-note">
                  {ctx.lastReport.by} · {ctx.lastReport.ago}
                  {ctx.lastReport.note ? ` · “${ctx.lastReport.note}”` : ""}
                </div>
              </>
            ) : (
              <>
                <div className="field-value">No reports yet</div>
                <div className="field-note">
                  {s.tone === "ok" ? "Assumed working" : `Shown as ${s.word.toLowerCase()}: ${s.detail ?? "worked out from other reports"}`}
                </div>
              </>
            )}
          </div>

          <div className="field-box" data-testid="ctx-runs-on">
            <div className="field-label">Runs on</div>
            {ctx.runsOn.length ? (
              <div className="field-list">
                {ctx.runsOn.map((group, i) => (
                  <div key={i} className="field-item">
                    {group.map((d, j) => (
                      <span key={d.name}>
                        {j > 0 && <em> or </em>}
                        <SectorIcon sector={d.sector} size={16} />{d.name}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            ) : (
              <div className="field-note">The national grid (outside this town)</div>
            )}
            {node.bufferMinutes > 0 && (
              <div className="field-note">
                Backup: {node.bufferLabel ?? "backup"} · {fmtAbout(node.bufferMinutes).replace("about ", "")}
              </div>
            )}
          </div>

          <div className="field-box stakes" data-testid="ctx-keeps">
            <div className="field-label">If this stops</div>
            {shown.length ? (
              <>
                <div className="field-value txt-bad">{ctx.keepsRunning.length} more service{ctx.keepsRunning.length === 1 ? "" : "s"} go down</div>
                <div className="field-list">
                  {shown.map((d) => (
                    <div key={d.id} className="field-item">
                      <SectorIcon sector={d.sector} size={16} />{d.name}
                    </div>
                  ))}
                  {more > 0 && <div className="field-note">+ {more} more</div>}
                </div>
              </>
            ) : (
              <div className="field-note">Nothing else depends on it</div>
            )}
          </div>
        </div>

        <div className="sheet-question">What do you see?</div>
        <div className="big-buttons">
          <button className="big ok" onClick={() => send("working")}>
            <StatusGlyph tone="ok" size={34} />
            {STATUS_WORD.working}
          </button>
          <button className="big warn" onClick={() => send("struggling")}>
            <StatusGlyph tone="warn" size={34} />
            {STATUS_WORD.struggling}
          </button>
          <button className="big bad" onClick={() => send("failed")}>
            <StatusGlyph tone="bad" size={34} />
            {STATUS_WORD.failed}
          </button>
        </div>
        {(props.state.status === "failed" || props.state.status === "struggling") && (
          <button className="restore" onClick={() => send("fixed")}>It's been fixed</button>
        )}

        {filed && (
          <div className="filed-overlay" data-testid="filed-stamp">
            <div className={`filed-stamp stamp-${filed === "fixed" ? "working" : filed}`}>
              <div className="filed-top">Reported</div>
              <div className="filed-word">{filed === "fixed" ? "Fixed" : STAMP_TEXT[filed]}</div>
              <div className="filed-no">No. {String(ctx.number).padStart(4, "0")} · {time}</div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Add details (after filing) ----------

export function DetailsSheet(props: {
  node: ServiceNode;
  number: number;
  onSave: (d: { note?: string; backupRunning?: boolean }) => void;
  onClose: () => void;
}) {
  const [note, setNote] = useState<string | undefined>();
  const [backup, setBackup] = useState<"yes" | "no" | "unknown">("unknown");
  const { node } = props;
  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet form" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add details">
        <div className="form-strip">
          <span>Form CD-1 · Extra details</span>
          <span>No. {String(props.number).padStart(4, "0")}</span>
        </div>
        <div className="sheet-head">
          <span className="sheet-icon"><SectorIcon sector={node.sector} size={30} /></span>
          <div className="sheet-titles">
            <div className="sheet-title">{node.name}</div>
            <div className="form-typed">All optional. Tap what applies.</div>
          </div>
          <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
        </div>
        <div className="sheet-question">What did you notice?</div>
        <div className="extra-row wrap">
          {QUICK_NOTES.map((q) => (
            <button key={q} className={`chip big-chip ${note === q ? "on" : ""}`} onClick={() => setNote(note === q ? undefined : q)}>{q}</button>
          ))}
        </div>
        {node.bufferMinutes > 0 && (
          <>
            <div className="sheet-question">Is the {node.bufferLabel ?? "backup"} running?</div>
            <div className="extra-row">
              {(["yes", "no", "unknown"] as const).map((v) => (
                <button key={v} className={`chip big-chip ${backup === v ? "on" : ""}`} onClick={() => setBackup(v)}>
                  {v === "yes" ? "Yes" : v === "no" ? "No" : "Don't know"}
                </button>
              ))}
            </div>
          </>
        )}
        <button
          className="big plain"
          onClick={() => props.onSave({ note, backupRunning: backup === "unknown" ? undefined : backup === "yes" })}
        >
          Save details
        </button>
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
