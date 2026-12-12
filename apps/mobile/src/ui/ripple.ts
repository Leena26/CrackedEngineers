import { computeCascade, deriveState, type DominoEvent, type NodeId, type Scenario } from "@domino/engine";

export const RIPPLE_STEP_MS = 380;

/**
 * The order the dominoes fall after `nodeId` fails: the node itself, then every
 * service whose failure traces back to it, soonest first. Used for the animation.
 */
export function rippleOrder(scenario: Scenario, events: readonly DominoEvent[], nodeId: NodeId, now: number): NodeId[] {
  const preds = computeCascade(scenario, deriveState(scenario, events, now), now);
  const hit = scenario.nodes
    .filter((n) => n.id !== nodeId && preds[n.id].failAt !== undefined && preds[n.id].cause.includes(nodeId))
    .sort((a, b) => preds[a.id].failAt! - preds[b.id].failAt! || preds[a.id].cause.length - preds[b.id].cause.length)
    .map((n) => n.id);
  return [nodeId, ...hit];
}

let ctx: AudioContext | undefined;

/** A short wooden "clack", like a domino landing. Generated, so it works offline. */
export function clack(pitch = 1) {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520 * pitch, t);
    osc.frequency.exponentialRampToValueAtTime(140 * pitch, t + 0.07);
    gain.gain.setValueAtTime(0.35, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  } catch {
    /* sound is optional */
  }
}

export function buzz(ms = 25) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* optional */
  }
}
