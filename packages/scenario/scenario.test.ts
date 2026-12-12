import { describe, expect, it } from "vitest";
import { manchester, validateScenario } from "./index";

describe("manchester scenario", () => {
  it("is valid", () => expect(validateScenario(manchester)).toEqual([]));
  it("has 10 to 15 nodes", () => {
    expect(manchester.nodes.length).toBeGreaterThanOrEqual(10);
    expect(manchester.nodes.length).toBeLessThanOrEqual(15);
  });
  it("validator catches bad data", () => {
    const bad = { id: "x", name: "x", nodes: [{ ...manchester.nodes[2], id: "a", dependsOn: [{ anyOf: ["a", "nope"] }] }] };
    expect(validateScenario(bad).length).toBe(2);
  });
});
