import { useEffect, useRef, useState } from "react";
import type { NodeId, ReportDetails, Scenario } from "@domino/engine";
import { parseSpokenReport, type SpokenDraft, type Status3 } from "../lib/voice";
import { CANCELLED, type SpeechRecognizer } from "../plugins/speech";
import { FiledStamp, TIMING } from "./components";
import { STATUS_WORD } from "./format";
import { SectorIcon, StatusGlyph } from "./icons";
import { HOW_KNOWN_SHORT, PEOPLE } from "./reports";

export interface VoiceReport {
  nodeId: NodeId;
  status: Status3;
  details?: ReportDetails;
  note?: string;
}

const TONE: Record<Status3, "ok" | "warn" | "bad"> = { working: "ok", struggling: "warn", failed: "bad" };

/** Plain-word chips for what was picked out of the words. */
function detailChips(d: Partial<ReportDetails>): string[] {
  const out: string[] = [];
  for (const h of d.hazards ?? []) out.push(h);
  if (d.peopleAffected) out.push(`People: ${PEOPLE[d.peopleAffected]}`);
  if (d.injuries === "yes") out.push("Someone hurt");
  if (d.injuries === "no") out.push("Nobody hurt");
  if (d.access === "no") out.push("Vehicles can't get in");
  if (d.access === "yes") out.push("Vehicles can get in");
  if (d.howKnown) out.push(HOW_KNOWN_SHORT[d.howKnown]);
  return out;
}

/**
 * "Say what you see": listen (or type), read a draft report out of the words, and let the person
 * check it before it is filed. Filing itself is done by the app, exactly like a tapped report.
 */
export function VoiceSheet(props: {
  scenario: Scenario;
  recognizer: SpeechRecognizer;
  number: number;
  onFile: (r: VoiceReport) => void;
  /** Open the normal Form CD-1 for this service. */
  onChange: (nodeId: NodeId) => void;
  onClose: () => void;
}) {
  const { scenario, recognizer } = props;
  const [phase, setPhase] = useState<"listening" | "typing" | "confirm">("listening");
  const [attempt, setAttempt] = useState(0);
  const [partial, setPartial] = useState("");
  const [typed, setTyped] = useState("");
  const [problem, setProblem] = useState<string | undefined>();
  const [draft, setDraft] = useState<SpokenDraft | null>(null);
  const [nodeId, setNodeId] = useState<NodeId | undefined>();
  const [status, setStatus] = useState<Status3 | undefined>();
  const [picking, setPicking] = useState(false);
  const [filed, setFiled] = useState<Status3 | null>(null);
  const listening = useRef(false);
  const time = new Date().toTimeString().slice(0, 5);
  const no = String(props.number).padStart(4, "0");

  function check(text: string) {
    const d = parseSpokenReport(text, scenario);
    setDraft(d);
    setNodeId(d.nodeId);
    setStatus(d.status);
    setPicking(!d.nodeId);
    setPhase("confirm");
  }

  useEffect(() => {
    if (phase !== "listening") return;
    let live = true;
    listening.current = true;
    setPartial("");
    recognizer
      .listen((t) => live && setPartial(t))
      .then((text) => {
        if (!live) return;
        if (text.trim()) check(text);
        else {
          setProblem("I didn't catch that. Try again, or type it.");
          setPhase("typing");
        }
      })
      .catch((e: unknown) => {
        if (!live) return;
        const msg = e instanceof Error ? e.message : String(e);
        if (msg === CANCELLED) return;
        setProblem(msg);
        setPhase("typing");
      })
      .finally(() => {
        listening.current = false;
      });
    return () => {
      live = false;
      if (listening.current) recognizer.cancel();
    };
  }, [phase, attempt]);

  function again() {
    setProblem(undefined);
    setPhase("listening");
    setAttempt((a) => a + 1);
  }

  function file() {
    if (!nodeId || !status || filed || !draft) return;
    const details = draft.details as ReportDetails;
    const go = () => props.onFile({ nodeId, status, ...(Object.keys(details).length ? { details } : {}), ...(draft.note ? { note: draft.note } : {}) });
    if (TIMING.stampMs <= 0) return go();
    setFiled(status);
    setTimeout(go, TIMING.stampMs);
  }

  const node = nodeId ? scenario.nodes.find((n) => n.id === nodeId) : undefined;
  const chips = draft ? detailChips(draft.details) : [];

  return (
    <div className="sheet-backdrop" onClick={() => !filed && props.onClose()}>
      <div className={`sheet form voice ${filed ? "is-filed" : ""}`} onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Voice report" data-testid="voice-sheet">
        <div className="form-strip">
          <span>Form CD-1 · Voice report</span>
          <span>No. {no}</span>
        </div>

        {phase === "listening" && (
          <>
            <div className="sheet-head">
              <span className="sheet-icon voice-live"><MicIcon size={28} /></span>
              <div className="sheet-titles">
                <div className="sheet-title voice-listening">Listening… say what you see</div>
                <div className="form-typed">Say the place and what's wrong. Works without internet.</div>
              </div>
              <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
            </div>
            <div className="field-box voice-said" data-testid="voice-partial">
              <div className="field-label">Heard so far</div>
              <div className="voice-transcript">{partial || <span className="voice-hint">e.g. “The water pump has stopped and there’s flooding”</span>}</div>
            </div>
            <div className="voice-actions">
              <button className="big ok" onClick={() => recognizer.stop()}>Done</button>
              <button className="big plain" onClick={() => { recognizer.cancel(); setProblem(undefined); setPhase("typing"); }}>Type instead</button>
              <button className="btn-text" onClick={props.onClose}>Cancel</button>
            </div>
          </>
        )}

        {phase === "typing" && (
          <>
            <div className="sheet-head">
              <span className="sheet-icon"><MicIcon size={28} /></span>
              <div className="sheet-titles">
                <div className="sheet-title">Type what you see</div>
                <div className="form-typed">The place and what's wrong, in your own words.</div>
              </div>
              <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
            </div>
            {problem && <div className="voice-problem" data-testid="voice-problem">{problem}</div>}
            <textarea
              className="voice-text"
              data-testid="voice-text"
              autoFocus
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              placeholder="e.g. The care home is on generator, running out of diesel"
              rows={3}
            />
            <div className="voice-actions">
              <button className="big ok" disabled={!typed.trim()} onClick={() => check(typed)}>Check report</button>
              <button className="big plain" onClick={again}>Try voice again</button>
              <button className="btn-text" onClick={props.onClose}>Cancel</button>
            </div>
          </>
        )}

        {phase === "confirm" && draft && (
          <>
            <div className="sheet-head">
              <span className="sheet-icon">{node ? <SectorIcon sector={node.sector} size={30} /> : <MicIcon size={28} />}</span>
              <div className="sheet-titles">
                <div className="sheet-title">Is this right?</div>
                <div className="form-typed">Check it, then file it. Nothing is sent until you do.</div>
              </div>
              <button className="btn-close" onClick={props.onClose} aria-label="Close">✕</button>
            </div>

            {(!draft.nodeId || !draft.status) && (
              <div className="voice-problem" data-testid="voice-unknown">
                {!draft.nodeId && !draft.status
                  ? "I couldn't tell which service, or what's wrong. Please pick below."
                  : !draft.nodeId
                    ? "I couldn't tell which service. Please pick one."
                    : "I couldn't tell if it's working. Please pick one."}
              </div>
            )}

            <div className="voice-grid">
              <div className="field-box" data-testid="voice-service">
                <div className="field-label">
                  Service
                  {node && !picking && <button className="link" onClick={() => setPicking(true)}>Not this one?</button>}
                </div>
                {node && !picking ? (
                  <div className="voice-service">
                    <SectorIcon sector={node.sector} size={24} />
                    <span className="field-value">{node.name}</span>
                    {draft.matched.serviceGuess && <span className="field-note">(best guess from “{draft.matched.service}”)</span>}
                  </div>
                ) : (
                  <div className="extra-row wrap voice-pick" data-testid="voice-pick">
                    {scenario.nodes.map((n) => (
                      <button key={n.id} className={`chip ${n.id === nodeId ? "on" : ""}`} onClick={() => { setNodeId(n.id); setPicking(false); }}>
                        {n.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="field-box" data-testid="voice-status">
                <div className="field-label">What you see</div>
                {status && draft.status ? (
                  <span className={`filed-chip st-${status} voice-stamp`}>{STATUS_WORD[status]}</span>
                ) : (
                  <div className="extra-row wrap">
                    {(["working", "struggling", "failed"] as Status3[]).map((s) => (
                      <button key={s} className={`chip big-chip ${status === s ? "on" : ""}`} onClick={() => setStatus(s)}>
                        <StatusGlyph tone={TONE[s]} size={18} /> {STATUS_WORD[s]}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="field-box" data-testid="voice-chips">
                <div className="field-label">Also heard</div>
                {chips.length ? (
                  <div className="extra-row wrap">
                    {chips.map((c) => <span key={c} className="chip on">{c}</span>)}
                  </div>
                ) : (
                  <div className="field-note">Nothing else</div>
                )}
              </div>

              <div className="field-box voice-said" data-testid="voice-transcript">
                <div className="field-label">
                  You said
                  <button className="link" onClick={again}>Say it again</button>
                </div>
                <div className="voice-transcript">“{draft.note}”</div>
              </div>
            </div>

            <div className="voice-actions">
              <button className="big ok" disabled={!nodeId || !status} onClick={file}>File report</button>
              <button className="big plain" onClick={() => (nodeId ? props.onChange(nodeId) : setPicking(true))}>Change</button>
              <button className="btn-text" onClick={props.onClose}>Cancel</button>
            </div>
          </>
        )}

        {filed && <FiledStamp status={filed} number={props.number} time={time} />}
      </div>
    </div>
  );
}

export function MicIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="9" y="2.5" width="6" height="12" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3.5M8.5 21.5h7" />
    </svg>
  );
}
