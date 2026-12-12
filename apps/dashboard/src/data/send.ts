// The control room can direct collection: it sends a "please check" request into the
// event log through the base station's normal /sync, like any other device.
import { CONTROL_ROOM, nextSeq, type DominoEvent, type NodeId } from "@domino/engine";

export const CONTROL_ROOM_ID = CONTROL_ROOM;
const params = new URLSearchParams(location.search);

export async function sendCheckRequest(events: readonly DominoEvent[], nodeId: NodeId, note?: string): Promise<boolean> {
  const base = params.get("base") ?? location.host;
  const proto = location.protocol === "https:" ? "https" : "http";
  const seq = nextSeq(events, CONTROL_ROOM_ID);
  const now = Date.now();
  const out: DominoEvent[] = [];
  // first time: say who we are, so every device shows "Control room asks…"
  if (!events.some((e) => e.deviceId === CONTROL_ROOM_ID && e.kind === "heartbeat")) {
    out.push({ kind: "heartbeat", id: `${CONTROL_ROOM_ID}:${seq}`, deviceId: CONTROL_ROOM_ID, seq, ts: now - 1, deviceName: "Control room" });
  }
  const rs = seq + out.length;
  out.push({ kind: "request", id: `${CONTROL_ROOM_ID}:${rs}`, deviceId: CONTROL_ROOM_ID, seq: rs, ts: now, nodeId, ...(note ? { note } : {}) });
  try {
    const res = await fetch(`${proto}://${base}/sync`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ deviceId: CONTROL_ROOM_ID, deviceName: "Control room", vector: {}, events: out }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
