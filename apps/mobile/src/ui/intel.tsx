import { useEffect, useState } from "react";
import {
  bearingDeg,
  compassPoint,
  distanceM,
  fmtDistance,
  CONTROL_ROOM,
  knownDevices,
  receivedBy,
  type CheckRequest,
  type Corroboration,
  type DeviceId,
  type DominoEvent,
  type VersionVector,
  type LatLng,
  type ServiceNode,
} from "@domino/engine";
import { fmtAgo, STATUS_WORD } from "./format";
import { SectorIcon } from "./icons";

// ---------------------------------------------------------------- corroboration badge

/** "Confirmed by 2 devices" / "Unverified · second-hand only" / "Disputed: Phone 1 says OK". Nothing for single/none. */
export function corroText(c: Corroboration | undefined, nameOf: (id: DeviceId) => string): { tone: string; text: string } | null {
  if (!c) return null;
  if (c.level === "confirmed") return { tone: "ok", text: `✓ Confirmed by ${c.agree.length} devices` };
  if (c.level === "unverified") return { tone: "warn", text: "? Unverified · second-hand only" };
  if (c.level === "disputed") {
    const d = c.disagree[0];
    const more = c.disagree.length > 1 ? ` +${c.disagree.length - 1}` : "";
    return { tone: "bad", text: `⚠ Disputed: ${nameOf(d.deviceId)} says ${STATUS_WORD[d.status]}${more}` };
  }
  return null;
}

export function CorroBadge(props: { c?: Corroboration; nameOf: (id: DeviceId) => string }) {
  const t = corroText(props.c, props.nameOf);
  if (!t) return null;
  return (
    <span className={`corro corro-${t.tone}`} data-testid="corro">
      {t.text}
    </span>
  );
}

// ---------------------------------------------------------------- check requests (tasking)

/** Open requests first, then ones answered in the last 10 minutes. */
export function TaskStrip(props: {
  requests: CheckRequest[];
  nodeById: Map<string, ServiceNode>;
  nameOf: (id: DeviceId) => string;
  me: DeviceId;
  now: number;
  onCheck: (nodeId: string) => void;
}) {
  const open = props.requests.filter((r) => !r.answer);
  const done = props.requests.filter((r) => r.answer && props.now - r.answer.ts < 10 * 60_000);
  if (!open.length && !done.length) return null;
  const who = (id: DeviceId) => (id === props.me ? "You" : props.nameOf(id));
  return (
    <div className="tasks" data-testid="tasks">
      {open.slice(0, 2).map((r) => {
        const node = props.nodeById.get(r.request.nodeId);
        return (
          <div key={r.request.id} className="task open" data-testid={`task-${r.request.nodeId}`}>
            <span className="task-tag">Check request</span>
            <span className="task-text">
              <b>{who(r.request.deviceId)}</b> {r.request.deviceId === props.me ? "asked" : "asks"}: please check <b>{node?.name}</b>
              {r.request.note ? ` (${r.request.note})` : ""} · {fmtAgo(props.now - r.request.ts)}
            </span>
            <button className="btn task-btn" onClick={() => props.onCheck(r.request.nodeId)}>
              Check now
            </button>
          </div>
        );
      })}
      {done.slice(0, open.length ? 1 : 2).map((r) => (
        <div key={r.request.id} className="task done">
          <span className="task-tag">Answered</span>
          <span className="task-text">
            {props.nodeById.get(r.request.nodeId)?.name}: <b>{r.answer!.kind === "restored" ? "Fixed" : STATUS_WORD[r.answer!.status]}</b>, reported by{" "}
            {who(r.answer!.deviceId)} · {fmtAgo(props.now - r.answer!.ts)}
          </span>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Go there (offline navigation)

export interface GoTarget {
  name: string;
  sector?: ServiceNode["sector"];
  at: LatLng;
  hazards?: string[];
  vehicles?: "yes" | "no" | "unsure";
}

/** Compass heading of the top of the screen, if the device has a compass. */
function useHeading(): number | null {
  const [h, setH] = useState<number | null>(null);
  useEffect(() => {
    const angle = () => (typeof screen !== "undefined" && screen.orientation ? screen.orientation.angle : 0);
    const onAbs = (e: DeviceOrientationEvent) => {
      if (e.alpha == null) return;
      setH((360 - e.alpha + angle()) % 360);
    };
    const onIos = (e: DeviceOrientationEvent & { webkitCompassHeading?: number }) => {
      if (typeof e.webkitCompassHeading === "number") setH((e.webkitCompassHeading + angle()) % 360);
    };
    window.addEventListener("deviceorientationabsolute", onAbs as EventListener);
    window.addEventListener("deviceorientation", onIos as EventListener);
    return () => {
      window.removeEventListener("deviceorientationabsolute", onAbs as EventListener);
      window.removeEventListener("deviceorientation", onIos as EventListener);
    };
  }, []);
  return h;
}

/** Live GPS position. GPS needs no internet or phone signal. */
function usePosition(): { at: LatLng | null; accuracy?: number; failed: boolean } {
  const [pos, setPos] = useState<{ at: LatLng | null; accuracy?: number; failed: boolean }>({ at: null, failed: false });
  useEffect(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setPos({ at: null, failed: true });
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (p) => setPos({ at: { lat: p.coords.latitude, lng: p.coords.longitude }, accuracy: Math.round(p.coords.accuracy), failed: false }),
      () => setPos((cur) => ({ ...cur, failed: !cur.at })),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);
  return pos;
}

export function GoThere(props: { target: GoTarget; onClose: () => void; fix?: { at: LatLng | null; accuracy?: number; failed: boolean }; heading?: number | null }) {
  const livePos = usePosition();
  const liveHeading = useHeading();
  const pos = props.fix ?? livePos;
  const heading = props.heading !== undefined ? props.heading : liveHeading;
  const { target } = props;

  let body;
  if (!pos.at) {
    body = <div className="go-wait">{pos.failed ? "No GPS fix here. Step outside or near a window." : "Finding your position (works with no internet or signal)…"}</div>;
  } else {
    const dist = distanceM(pos.at, target.at);
    const bearing = bearingDeg(pos.at, target.at);
    const arrived = dist < Math.max(25, pos.accuracy ?? 0);
    const rotate = heading == null ? bearing : bearing - heading;
    body = arrived ? (
      <div className="go-arrived" data-testid="go-arrived">You're there</div>
    ) : (
      <>
        <div className="go-dial">
          <svg className="go-arrow" viewBox="0 0 100 100" style={{ transform: `rotate(${rotate}deg)` }} data-testid="go-arrow" aria-hidden>
            <path d="M50 4 L76 38 L58 38 L58 94 L42 94 L42 38 L24 38 Z" />
          </svg>
          {/* only without a compass is "up" fixed to north */}
          {heading == null && <span className="go-north">Top of screen = north</span>}
        </div>
        <div className="go-dist" data-testid="go-dist">{fmtDistance(dist)}</div>
        <div className="go-dir">Head {compassPoint(bearing)}</div>
        <div className="go-note">
          {heading == null
            ? "No compass on this device: hold it with the top of the screen facing north."
            : "The arrow turns as you turn. Follow it."}
          {pos.accuracy ? ` GPS ±${pos.accuracy} m.` : ""}
        </div>
      </>
    );
  }

  return (
    <div className="go-screen" role="dialog" aria-label={`Go to ${target.name}`} data-testid="go-there">
      <div className="form-strip">
        <span>Go there · No internet needed</span>
        <button className="go-close" onClick={props.onClose} aria-label="Close navigation">✕</button>
      </div>
      <div className="go-head">
        {target.sector && <span className="sheet-icon"><SectorIcon sector={target.sector} size={28} /></span>}
        <div className="sheet-title">{target.name}</div>
      </div>
      {body}
      {(target.vehicles || target.hazards?.length) && (
        <div className="go-warn">
          {target.vehicles === "no" && <span className="tag urgent">Vehicles can't reach it: go on foot</span>}
          {target.vehicles === "yes" && <span className="tag">Vehicles can reach it</span>}
          {target.hazards?.map((h) => (
            <span key={h} className="tag hazard">{h}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- delivery receipts

export interface ReceiptCtx {
  events: readonly DominoEvent[];
  /** Vectors this device holds directly: peers' hellos and the base station's reply. */
  direct: Record<DeviceId, VersionVector>;
  me: DeviceId;
  now: number;
  nameOf: (id: DeviceId) => string;
  /** A control room address is set, so the control room is expected to receive reports. */
  controlRoom: boolean;
}

/** Who has this event and who is still waiting: "✓ Phone 1 · ✓ Control room · ⏳ Tablet 2". */
export function receiptParts(ev: DominoEvent, ctx: ReceiptCtx): { id: DeviceId; name: string; got: boolean }[] {
  const got = new Set(receivedBy(ev, ctx.events, ctx.direct));
  const expected = knownDevices(ctx.events, ctx.now, { includeControlRoom: ctx.controlRoom || got.has(CONTROL_ROOM) });
  const ids = [...new Set([...got, ...expected])].filter((id) => id !== ev.deviceId && id !== ctx.me);
  const name = (id: DeviceId) => (id === CONTROL_ROOM ? "Control room" : ctx.nameOf(id).split(",")[0]);
  // received first, then waiting; the control room last in each group
  const order = (id: DeviceId) => (got.has(id) ? 0 : 2) + (id === CONTROL_ROOM ? 1 : 0);
  return ids.map((id) => ({ id, name: name(id), got: got.has(id) }))
    .sort((a, b) => order(a.id) - order(b.id) || a.name.localeCompare(b.name));
}

export function Receipt({ ev, ctx, prefix }: { ev: DominoEvent; ctx: ReceiptCtx; prefix?: string }) {
  const parts = receiptParts(ev, ctx);
  if (!parts.length) {
    if (ev.deviceId !== ctx.me) return null;
    return <span className="receipt muted" data-testid="receipt">Saved on this device · will send when someone is nearby</span>;
  }
  return (
    <span className="receipt" data-testid="receipt">
      {prefix}
      {parts.map((p, i) => (
        <span key={p.id} className={p.got ? "got" : "wait"}>{i ? " · " : ""}{p.got ? "✓" : "⏳"} {p.name}</span>
      ))}
    </span>
  );
}
