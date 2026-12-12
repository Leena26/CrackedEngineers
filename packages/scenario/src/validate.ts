import type { Scenario } from "@domino/engine";

/** Returns a list of problems; empty means valid. */
export function validateScenario(s: Scenario): string[] {
  const errors: string[] = [];
  const ids = new Set<string>();
  if (!s.id) errors.push("scenario has no id");
  for (const n of s.nodes) {
    if (ids.has(n.id)) errors.push(`duplicate node id: ${n.id}`);
    ids.add(n.id);
  }
  for (const n of s.nodes) {
    if (!n.name) errors.push(`${n.id}: missing name`);
    const { x, y } = n.position ?? ({} as { x: number; y: number });
    if (!(x >= 0 && x <= 1000 && y >= 0 && y <= 1000)) errors.push(`${n.id}: position out of range 0..1000`);
    if (!(n.bufferMinutes >= 0)) errors.push(`${n.id}: bufferMinutes must be >= 0`);
    n.dependsOn.forEach((g, gi) => {
      if (g.anyOf.length === 0) errors.push(`${n.id}: dependsOn group ${gi} is empty`);
      for (const d of g.anyOf) {
        if (d === n.id) errors.push(`${n.id}: depends on itself`);
        else if (!ids.has(d)) errors.push(`${n.id}: depends on unknown id ${d}`);
      }
    });
  }
  return errors;
}
