import { useEffect, useRef, useState } from "react";
import type { NodeState, Prediction, ServiceNode } from "@domino/engine";
import { backupLine, backupQuestion, learnedTag, plainStatus, STATUS_WORD } from "./format";
import { SectorIcon, StatusGlyph } from "./icons";
import { CorroBadge, type GoTarget } from "./intel";
import type { Corroboration, Learned } from "@domino/engine";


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
  corro?: Corroboration;
  /** Backup time corrected from what happened in the field, if any. */
  learned?: Learned;
  /** This service's predicted failure rests on one unverified (second-hand) report. */
  unverified?: boolean;
  deviceName?: (id: string) => string;
  onTap: () => void;
}) {
  const s = plainStatus(props.state, props.pred, props.now, props.nameOf, props.node.bufferLabel);
  return (
    <button
      className={`row-item tone-${s.tone} ${props.flash ? "flash" : ""} ${props.rippleIndex !== undefined ? "topple" : ""} ${props.unverified ? "unverified" : ""}`}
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
        <BackupGauge node={props.node} pred={props.pred} />
        {props.deviceName && <CorroBadge c={props.corro} nameOf={props.deviceName} />}
        {props.unverified && <span className="corro corro-warn">If the unverified report is true</span>}
        {props.learned && props.learned.learned !== props.learned.prior && <span className="corro learned">{learnedTag(props.learned)}</span>}
      </span>
      <span className="row-status">
        <StatusGlyph tone={s.tone} />
        {s.word}
      </span>
    </button>
  );
}

/** Draining gauge for a service running on backup: how much of its backup is left. */
export function BackupGauge({ node, pred }: { node: ServiceNode; pred: Prediction }) {
  if (pred.status === "failed" || pred.minutesLeft === undefined || pred.failAt === undefined || node.bufferMinutes <= 0) return null;
  const left = Math.max(0, Math.min(1, pred.minutesLeft / node.bufferMinutes));
  return (
    <span className={`gauge ${left < 0.25 ? "low" : ""}`} role="meter" aria-label={`${Math.round(left * 100)}% of backup left`}
      aria-valuenow={Math.round(left * 100)} aria-valuemin={0} aria-valuemax={100} data-testid={`gauge-${node.id}`}>
      <span style={{ width: `${left * 100}%` }} />
    </span>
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
export const TIMING = { stampMs: 700, ghostTapMs: 500 };

export interface FormContext {
  /** Report number this filing will get, e.g. 42 */
  number: number;
  deviceName: string;
  /** "Substation North, Water Tower" style list of what it runs on */
  runsOn: { name: string; sector: ServiceNode["sector"] }[][];
  /** Services that would eventually stop if this one stops, soonest first */
  keepsRunning: { id: string; name: string; sector: ServiceNode["sector"] }[];
  lastReport?: { word: string; tone: string; by: string; ago: string; note?: string; photo?: string };
  /** How many reports exist for this service (all devices). */
  reportCount: number;
  corro?: Corroboration;
  /** Where the most recent located report was filed, for Go there. */
  goTarget?: GoTarget;
}

type Status3 = "working" | "struggling" | "failed";
const STAMP_TEXT: Record<Status3, string> = { working: "OK", struggling: "Problems", failed: "Not working" };

export function ReportSheet(props: {
  node: ServiceNode;
  learned?: Learned;
  state: NodeState;
  pred: Prediction;
  now: number;
  ctx: FormContext;
  onReport: (status: Status3) => void;
  onRestored: () => void;
  onClose: () => void;
  onShowReports: () => void;
  nameOf?: (id: string) => string;
  onAskCheck?: () => void;
  onGoThere?: (t: GoTarget) => void;
  deviceName?: (id: string) => string;
}) {
  const [filed, setFiled] = useState<Status3 | "fixed" | null>(null);
  const { node, ctx } = props;
  const s = plainStatus(props.state, props.pred, props.now, props.nameOf, node.bufferLabel);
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
          {props.onAskCheck && (
            <button className="btn ask-btn" onClick={props.onAskCheck} title="Ask nearby devices to go and check">
              Ask someone to check
            </button>
          )}
          <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
        </div>

        <div className="form-fields">
          <div className="field-box" data-testid="ctx-last">
            <div className="field-label">
              Last report
              {ctx.reportCount > 0 && (
                <button className="link" onClick={props.onShowReports}>See all {ctx.reportCount} →</button>
              )}
            </div>
            {ctx.lastReport ? (
              <>
                <div className={`field-value txt-${ctx.lastReport.tone}`}>{ctx.lastReport.word}</div>
                <div className="field-note">
                  {ctx.lastReport.by} · {ctx.lastReport.ago}
                  {ctx.lastReport.note ? ` · “${ctx.lastReport.note}”` : ""}
                </div>
                {ctx.lastReport.photo && <img className="last-photo" src={ctx.lastReport.photo} alt="Last report photo" />}
                {props.deviceName && <CorroBadge c={ctx.corro} nameOf={props.deviceName} />}
                {ctx.goTarget && props.onGoThere && (
                  <button className="link go-link" onClick={() => props.onGoThere!(ctx.goTarget!)}>📍 Go there →</button>
                )}
              </>
            ) : (
              <>
                <div className="field-value">No reports yet</div>
                <div className="field-note">
                  {s.tone === "ok" ? "Assumed working" : `Worked out from other reports${s.detail ? ` · ${s.detail}` : ""}`}
                </div>
              </>
            )}
          </div>

          {props.pred.cause.length > 1 && (
            <div className="field-box why" data-testid="ctx-why">
              <div className="field-label">Why?</div>
              <div className="why-chain">
                {props.pred.cause.map((id, i, all) => (
                  <span key={id}>{i > 0 && <em> → </em>}{i === all.length - 1 ? <b>{node.name}</b> : (props.nameOf ?? ((x: string) => x))(id)}</span>
                ))}
              </div>
            </div>
          )}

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
              <div className="field-note">{backupLine(node.bufferLabel, node.bufferMinutes, props.learned)}</div>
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

        {filed && <FiledStamp status={filed} number={ctx.number} time={time} />}
      </div>
    </div>
  );
}

/** The REPORTED stamp slammed onto a form when it is filed. */
export function FiledStamp({ status, number, time }: { status: Status3 | "fixed"; number: number; time: string }) {
  return (
    <div className="filed-overlay" data-testid="filed-stamp">
      <div className={`filed-stamp stamp-${status === "fixed" ? "working" : status}`}>
        <div className="filed-top">Reported</div>
        <div className="filed-word">{status === "fixed" ? "Fixed" : STAMP_TEXT[status]}</div>
        <div className="filed-no">No. {String(number).padStart(4, "0")} · {time}</div>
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
