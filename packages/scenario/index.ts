import type { Scenario } from "@domino/engine";
import manchesterJson from "./manchester.json";

export const manchester = manchesterJson as Scenario;

/** Returns a list of problems; empty means valid. */
export function validateScenario(s: Scenario): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const n of s.nodes) {
    if (ids.has(n.id)) errors.push(`duplicate id ${n.id}`);
    ids.add(n.id);
  }
  for (const n of s.nodes) {
    if (!n.name) errors.push(`${n.id}: missing name`);
    if (n.bufferMinutes < 0) errors.push(`${n.id}: negative buffer`);
    const { x, y } = n.position ?? { x: NaN, y: NaN };
    if (!(x >= 0 && x <= 1000 && y >= 0 && y <= 1000)) errors.push(`${n.id}: position out of range`);
    for (const g of n.dependsOn) {
      if (!g.anyOf.length) errors.push(`${n.id}: empty dependency group`);
      for (const d of g.anyOf) {
        if (d === n.id) errors.push(`${n.id}: depends on itself`);
        if (!ids.has(d)) errors.push(`${n.id}: unknown dependency ${d}`);
      }
    }
  }
  return errors;
}
