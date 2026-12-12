import { useEffect, useMemo, useState } from "react";
import {
  activeEvents,
  buildSitrep,
  type DeviceId,
  type DominoEvent,
  type HowKnown,
  type NodeId,
  type PeopleAffected,
  type ReportDetails,
  type ReportEvent,
  type Scenario,
  type ServiceNode,
  type YesNoUnsure,
} from "@domino/engine";
import { fmtFix, getLocation, takePhoto, type Fix } from "../lib/capture";
import { backupQuestion, fmtAgo, STATUS_WORD } from "./format";
import { SectorIcon, StatusGlyph } from "./icons";
import { Receipt, type GoTarget, type ReceiptCtx } from "./intel";

// ---------- plain-word labels (METHANE checklist, lay version) ----------

export const HOW_KNOWN: Record<HowKnown, string> = { seen: "I can see it myself", told: "Someone told me", unsure: "Not sure" };
export const HOW_KNOWN_SHORT: Record<HowKnown, string> = { seen: "Seen first-hand", told: "Second-hand", unsure: "Unconfirmed" };
export const HAZARDS = ["Flooding", "Fire or smoke", "Fallen power lines", "Gas smell", "Road blocked", "Building damage", "No fuel", "No staff"];
export const PEOPLE: Record<PeopleAffected, string> = { none: "No one", few: "A few (1–10)", many: "Many (10–100)", lots: "Lots (100+)" };
const YNU: Record<YesNoUnsure, string> = { yes: "Yes", no: "No", unsure: "Not sure" };

export interface DetailsInput {
  details?: ReportDetails;
  photo?: string;
  note?: string;
  backupRunning?: boolean;
}

function Choice<T extends string>(props: { options: Record<T, string>; value?: T; onChange: (v: T | undefined) => void; testid?: string }) {
  return (
    <div className="extra-row wrap" data-testid={props.testid}>
      {(Object.keys(props.options) as T[]).map((k) => (
        <button key={k} className={`chip big-chip ${props.value === k ? "on" : ""}`} onClick={() => props.onChange(props.value === k ? undefined : k)}>
          {props.options[k]}
        </button>
      ))}
    </div>
  );
}

// ---------- Add details (after filing): everything optional ----------

export function DetailsSheet(props: {
  node: ServiceNode;
  number: number;
  /** The status already filed, shown so the user knows the report is safe. */
  status?: "working" | "struggling" | "failed";
  /** Injected for tests; defaults to the device camera / GPS. */
  capture?: { photo: () => Promise<string | null>; locate: () => Promise<Fix | null> };
  onSave: (d: DetailsInput) => void;
  onClose: () => void;
}) {
  const cap = props.capture ?? { photo: takePhoto, locate: () => getLocation() };
  const { node } = props;
  const [photo, setPhoto] = useState<string | undefined>();
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [loc, setLoc] = useState<Fix | null | "finding" | "none">("finding");
  const [howKnown, setHowKnown] = useState<HowKnown | undefined>();
  const [hazards, setHazards] = useState<string[]>([]);
  const [people, setPeople] = useState<PeopleAffected | undefined>();
  const [injuries, setInjuries] = useState<YesNoUnsure | undefined>();
  const [access, setAccess] = useState<YesNoUnsure | undefined>();
  const [backup, setBackup] = useState<"yes" | "no" | "unknown">("unknown");

  // Try for a GPS fix straight away; it's optional and works offline.
  useEffect(() => {
    let live = true;
    cap.locate().then((f) => live && setLoc(f ?? "none"));
    return () => {
      live = false;
    };
  }, []);

  async function addPhoto() {
    setBusyPhoto(true);
    const p = await cap.photo();
    setBusyPhoto(false);
    if (p) setPhoto(p);
  }

  function save() {
    const details: ReportDetails = {
      ...(howKnown ? { howKnown } : {}),
      ...(hazards.length ? { hazards } : {}),
      ...(people ? { peopleAffected: people } : {}),
      ...(injuries ? { injuries } : {}),
      ...(access ? { access } : {}),
      ...(loc && typeof loc === "object" ? { location: loc } : {}),
    };
    props.onSave({
      ...(Object.keys(details).length ? { details } : {}),
      ...(photo ? { photo } : {}),
      // short summary for devices/dashboards that only read `note`
      ...(hazards.length ? { note: hazards.slice(0, 2).join(", ") } : {}),
      ...(backup !== "unknown" ? { backupRunning: backup === "yes" } : {}),
    });
  }

  return (
    <div className="sheet-backdrop" onClick={props.onClose}>
      <div className="sheet form details" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Add details">
        <div className="form-strip">
          <span>Form CD-1 · Report filed ✓</span>
          <span>No. {String(props.number).padStart(4, "0")}</span>
        </div>
        <div className="sheet-head">
          <span className="sheet-icon"><SectorIcon sector={node.sector} size={30} /></span>
          <div className="sheet-titles">
            <div className="sheet-title">
              {node.name}
              {props.status && <span className={`filed-chip st-${props.status}`}>Filed: {STATUS_WORD[props.status]}</span>}
            </div>
            <div className="form-typed">Your report is already sent. Can you tell us more? Everything here is optional.</div>
          </div>
          <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
        </div>

        <div className="details-grid">
          <div className="details-col">
            <div className="field-box photo-box">
              <div className="field-label">Photo</div>
              {photo ? (
                <>
                  <img className="photo-preview" src={photo} alt="Your photo" data-testid="photo-preview" />
                  <div className="extra-row">
                    <button className="chip" onClick={addPhoto}>Retake</button>
                    <button className="chip" onClick={() => setPhoto(undefined)}>Remove</button>
                    <span className="field-note">Shrunk to send without internet</span>
                  </div>
                </>
              ) : (
                <button className="photo-add" onClick={addPhoto} disabled={busyPhoto}>
                  <CameraIcon />
                  {busyPhoto ? "Opening camera…" : "Take a photo"}
                </button>
              )}
            </div>

            <div className="field-box">
              <div className="field-label">Where exactly</div>
              {loc === "finding" ? (
                <div className="field-note">Finding your location (works with no internet)…</div>
              ) : loc === "none" || loc === null ? (
                <div className="extra-row">
                  <span className="field-note">No GPS fix here.</span>
                  <button className="chip" onClick={() => { setLoc("finding"); cap.locate().then((f) => setLoc(f ?? "none")); }}>Try again</button>
                </div>
              ) : (
                <div className="extra-row" data-testid="location">
                  <span className="loc-pin">📍</span>
                  <span className="field-value small">{fmtFix(loc)}</span>
                  <button className="chip" onClick={() => setLoc("none")}>Don't include</button>
                </div>
              )}
            </div>
          </div>

          <div className="details-col">
            <div className="q">How do you know?</div>
            <Choice options={HOW_KNOWN} value={howKnown} onChange={setHowKnown} testid="how-known" />

            <div className="q">What's there? <span className="q-hint">Pick any</span></div>
            <div className="extra-row wrap">
              {HAZARDS.map((h) => (
                <button key={h} className={`chip big-chip ${hazards.includes(h) ? "on" : ""}`} onClick={() => setHazards((cur) => (cur.includes(h) ? cur.filter((x) => x !== h) : [...cur, h]))}>
                  {h}
                </button>
              ))}
            </div>

            <div className="q">How many people are affected?</div>
            <Choice options={PEOPLE} value={people} onChange={setPeople} />

            <div className="q-row">
              <div>
                <div className="q">Is anyone hurt?</div>
                <Choice options={YNU} value={injuries} onChange={setInjuries} />
              </div>
              <div>
                <div className="q">Can emergency vehicles reach it?</div>
                <Choice options={YNU} value={access} onChange={setAccess} />
              </div>
            </div>

            {node.bufferMinutes > 0 && (
              <>
                <div className="q">{backupQuestion(node.bufferLabel)}</div>
                <div className="extra-row">
                  {(["yes", "no", "unknown"] as const).map((v) => (
                    <button key={v} className={`chip big-chip ${backup === v ? "on" : ""}`} onClick={() => setBackup(v)}>
                      {v === "yes" ? "Yes" : v === "no" ? "No" : "Don't know"}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="details-foot">
          <button className="big plain skip-details" onClick={props.onClose}>Skip, I'm done</button>
          <button className="big ok save-details" onClick={save}>Save details</button>
        </div>
      </div>
    </div>
  );
}

function CameraIcon() {
  return (
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
      <circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

// ---------- Reports log: every report, yours and received ----------

export interface LogEntry {
  id: string;
  ev: ReportEvent | (DominoEvent & { kind: "restored" });
  nodeId: NodeId;
  deviceId: DeviceId;
  ts: number;
  details?: ReportDetails;
  photo?: string;
  note?: string;
  source?: string;
}

/** One card per report; a later "details" event is folded into the report it belongs to. */
export function buildLog(events: readonly DominoEvent[], received: Map<string, { source: string }>): LogEntry[] {
  const byId = new Map<string, LogEntry>();
  const order: LogEntry[] = [];
  for (const e of activeEvents(events)) {
    if (e.kind !== "report" && e.kind !== "restored") continue;
    if (e.kind === "report" && e.detailsFor && byId.has(e.detailsFor)) {
      const target = byId.get(e.detailsFor)!;
      target.details = { ...target.details, ...e.details };
      target.photo = e.photo ?? target.photo;
      target.note = e.note ?? target.note;
      continue;
    }
    const entry: LogEntry = {
      id: e.id,
      ev: e,
      nodeId: e.nodeId,
      deviceId: e.deviceId,
      ts: e.ts,
      details: e.kind === "report" ? e.details : undefined,
      photo: e.kind === "report" ? e.photo : undefined,
      note: e.kind === "report" ? e.note : undefined,
      source: received.get(e.id)?.source,
    };
    byId.set(e.id, entry);
    order.push(entry);
  }
  return order.reverse(); // newest first
}

type Filter = "all" | "others" | "mine" | "photos";

export function ReportsLog(props: {
  events: readonly DominoEvent[];
  received: Map<string, { source: string }>;
  nodeById: Map<string, ServiceNode>;
  me: DeviceId;
  nameOf: (id: DeviceId) => string;
  now: number;
  onlyNode?: NodeId;
  onClose: () => void;
  onGoThere?: (t: GoTarget) => void;
  /** Delivery receipts on each card ("Reached: ✓ Phone 1 · ✓ Control room"). */
  receipt?: ReceiptCtx;
  /** Enables the SITREP button. */
  scenario?: Scenario;
  onCopied?: () => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [sitrep, setSitrep] = useState(false);
  const [onlyNode, setOnlyNode] = useState<NodeId | undefined>(props.onlyNode);
  const [zoom, setZoom] = useState<string | null>(null);
  const all = useMemo(() => buildLog(props.events, props.received), [props.events, props.received]);
  const list = all.filter(
    (e) =>
      (!onlyNode || e.nodeId === onlyNode) &&
      (filter === "all" || (filter === "mine" ? e.deviceId === props.me : filter === "others" ? e.deviceId !== props.me : !!e.photo)),
  );
  const counts = {
    all: all.length,
    others: all.filter((e) => e.deviceId !== props.me).length,
    mine: all.filter((e) => e.deviceId === props.me).length,
    photos: all.filter((e) => e.photo).length,
  };

  const via = (e: LogEntry) => {
    if (e.deviceId === props.me) return "Filed on this tablet";
    if (!e.source) return "Received earlier";
    if (e.source === "Base station") return "Received from the control room";
    return `Received directly from ${e.source} (no internet)`;
  };

  return (
    <div className="log-screen" role="dialog" aria-label="Reports log" data-testid="reports-log">
      <div className="form-strip log-strip">
        <span>Reports log · Collected in the field</span>
        <span>{all.length} report{all.length === 1 ? "" : "s"}</span>
      </div>
      <div className="log-head">
        <div className="sheet-title">Reports</div>
        <div className="extra-row wrap">
          {(["all", "others", "mine", "photos"] as Filter[]).map((f) => (
            <button key={f} className={`chip ${filter === f ? "on" : ""}`} onClick={() => setFilter(f)}>
              {f === "all" ? "All" : f === "others" ? "From others" : f === "mine" ? "Mine" : "With photo"} ({counts[f]})
            </button>
          ))}
          {onlyNode && (
            <button className="chip on" onClick={() => setOnlyNode(undefined)}>
              {props.nodeById.get(onlyNode)?.name} ✕
            </button>
          )}
        </div>
        {props.scenario && (
          <button className="btn sitrep-btn" onClick={() => setSitrep(true)} data-testid="sitrep-btn">SITREP</button>
        )}
        <button className="btn-close" onClick={props.onClose} aria-label="Close reports">✕</button>
      </div>

      <div className="log-list">
        {list.length === 0 && <div className="empty-log">No reports yet. Tap a service on the main screen to file one.</div>}
        {list.map((e) => {
          const node = props.nodeById.get(e.nodeId);
          const st = e.ev.kind === "restored" ? "working" : e.ev.status;
          const word = e.ev.kind === "restored" ? "Fixed" : STATUS_WORD[e.ev.status];
          const tone = st === "working" ? "ok" : st === "failed" ? "bad" : "warn";
          const d = e.details ?? {};
          return (
            <article key={e.id} className={`log-card tone-${tone}`} data-testid={`log-${e.id}`}>
              {e.photo ? (
                <button className="log-photo" onClick={() => setZoom(e.photo!)} aria-label="Open photo">
                  <img src={e.photo} alt={`Photo of ${node?.name}`} />
                </button>
              ) : (
                <span className="log-icon">{node && <SectorIcon sector={node.sector} size={30} />}</span>
              )}
              <div className="log-body">
                <div className="log-top">
                  <span className="log-name">{node?.name ?? e.nodeId}</span>
                  <span className="row-status"><StatusGlyph tone={tone} />{word}</span>
                </div>
                <div className="log-meta">
                  {e.deviceId === props.me ? "You" : props.nameOf(e.deviceId)} · {fmtAgo(props.now - e.ts)} ·{" "}
                  {new Date(e.ts).toTimeString().slice(0, 5)} · <span className="log-via">{via(e)}</span>
                </div>
                {props.receipt && (
                  <div className="log-reached"><Receipt ev={e.ev} ctx={props.receipt} prefix="Reached: " /></div>
                )}
                <div className="log-tags">
                  {d.howKnown && <span className={`tag known-${d.howKnown}`}>{HOW_KNOWN_SHORT[d.howKnown]}</span>}
                  {d.hazards?.map((h) => <span key={h} className="tag hazard">{h}</span>)}
                  {!d.hazards && e.note && <span className="tag hazard">{e.note}</span>}
                  {d.peopleAffected && <span className="tag">People: {PEOPLE[d.peopleAffected]}</span>}
                  {d.injuries && <span className={`tag ${d.injuries === "yes" ? "urgent" : ""}`}>Hurt: {YNU[d.injuries]}</span>}
                  {d.access && <span className="tag">Vehicles can reach: {YNU[d.access]}</span>}
                  {d.location && <span className="tag">📍 {fmtFix(d.location)}</span>}
                </div>
                {d.location && props.onGoThere && (
                  <button
                    className="btn go-btn"
                    onClick={() => props.onGoThere!({ name: node?.name ?? e.nodeId, sector: node?.sector, at: d.location!, hazards: d.hazards, vehicles: d.access })}
                  >
                    📍 Go there
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {sitrep && props.scenario && (
        <SitrepCard scenario={props.scenario} events={props.events} now={props.now} onCopied={props.onCopied} onClose={() => setSitrep(false)} />
      )}

      {zoom && (
        <div className="sheet-backdrop center" onClick={() => setZoom(null)}>
          <img className="photo-zoom" src={zoom} alt="Report photo" />
        </div>
      )}
    </div>
  );
}

/** SITREP: the same plain-English situation report every device builds from the same log. */
export function SitrepCard(props: { scenario: Scenario; events: readonly DominoEvent[]; now: number; onCopied?: () => void; onClose: () => void }) {
  const s = buildSitrep(props.scenario, props.events, props.now);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.text);
      props.onCopied?.();
    } catch {
      /* clipboard blocked: the text is on screen and selectable */
    }
  };
  return (
    <div className="sheet-backdrop center" onClick={props.onClose}>
      <div className="sheet sitrep-sheet" role="dialog" aria-label="Situation report" data-testid="sitrep" onClick={(e) => e.stopPropagation()}>
        <div className="form-strip"><span>Situation report</span><span>Same on every device</span></div>
        <pre className="sitrep-text">{s.text}</pre>
        <div className="sitrep-actions">
          <button className="big ok" onClick={copy}>Copy</button>
          <button className="big plain" onClick={props.onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
