import { describe, expect, it } from "vitest";
import { manchester, validateScenario } from "../src/index";
import type { Scenario } from "@domino/engine";

describe("manchester.json", () => {
  it("is valid", () => expect(validateScenario(manchester)).toEqual([]));
  it("has 13 nodes", () => expect(manchester.nodes).toHaveLength(13));
});

describe("validator catches", () => {
  const base = (): Scenario => JSON.parse(JSON.stringify(manchester));
  it("unknown dependency", () => {
    const s = base(); s.nodes[2].dependsOn = [{ anyOf: ["nope"] }];
    expect(validateScenario(s).join()).toMatch(/unknown id nope/);
  });
  it("self dependency", () => {
    const s = base(); s.nodes[2].dependsOn = [{ anyOf: [s.nodes[2].id] }];
    expect(validateScenario(s).join()).toMatch(/itself/);
  });
  it("position out of range", () => {
    const s = base(); s.nodes[0].position = { x: 1200, y: 5 };
    expect(validateScenario(s).join()).toMatch(/position/);
  });
  it("duplicate id", () => {
    const s = base(); s.nodes[1].id = s.nodes[0].id;
    expect(validateScenario(s).join()).toMatch(/duplicate/);
  });
});
