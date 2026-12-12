import { describe, expect, it } from "vitest";
import { manchester } from "@domino/scenario";
import { NOTE_MAX, parseSpokenReport } from "../src/lib/voice";

const parse = (s: string) => parseSpokenReport(s, manchester);

describe("parseSpokenReport: say what you see", () => {
  const cases: [string, { nodeId?: string; status?: string; details?: Record<string, unknown> }][] = [
    ["The water pump has stopped", { nodeId: "water-pump", status: "failed" }],
    ["Pumping station is not working", { nodeId: "water-pump", status: "failed" }],
    ["The hospital is fine", { nodeId: "hospital", status: "working" }],
    ["Hospital isn't working, it's on generator", { nodeId: "hospital", status: "failed" }],
    ["The care home is on the generator and running low on diesel", { nodeId: "care-home", status: "struggling" }],
    ["Phone exchange is down", { nodeId: "telecom-exchange", status: "failed" }],
    ["mast one has no signal", { nodeId: "mast-a", status: "failed" }],
    ["Mast B is flickering on and off", { nodeId: "mast-b", status: "struggling" }],
    ["Traffic lights are out on the high street", { nodeId: "traffic-control", status: "failed" }],
    ["The council control room is working", { nodeId: "control-room", status: "working" }],
    ["North substation is dead, there's smoke and the wires are down", {
      nodeId: "substation-north", status: "failed", details: { hazards: ["Fallen power lines", "Fire or smoke"] },
    }],
    ["The bridge has collapsed, we can't get an ambulance through", {
      nodeId: "road-bridge", status: "failed", details: { hazards: ["Building damage"], access: "no" },
    }],
    ["Petrol depot is out of diesel, nobody there", { nodeId: "fuel-depot", details: { hazards: ["No fuel", "No staff"] } }],
    ["Power was off at the substation south but it's back on now", { nodeId: "substation-south", status: "working" }],
    ["Water tower is flooded and I can smell gas", { nodeId: "water-tower", details: { hazards: ["Flooding", "Gas smell"] } }],
  ];
  for (const [text, want] of cases) {
    it(`"${text}"`, () => {
      const d = parse(text);
      if (want.nodeId) expect(d.nodeId).toBe(want.nodeId);
      if (want.status) expect(d.status).toBe(want.status);
      if (want.details) expect(d.details).toMatchObject(want.details);
    });
  }

  it("negation: 'not working' is not working", () => {
    expect(parse("the hospital is not working").status).toBe("failed");
    expect(parse("the hospital doesn't work").status).toBe("failed");
    expect(parse("the hospital is working").status).toBe("working");
    expect(parse("no problems at the hospital").status).toBe("working");
    expect(parse("the hospital has problems").status).toBe("struggling");
  });

  it("copes with small mis-hearings", () => {
    const a = parse("the hospitle has no power");
    expect(a).toMatchObject({ nodeId: "hospital", status: "failed" });
    expect(a.matched.serviceGuess).toBe(true);
    expect(parse("substaton north is down").nodeId).toBe("substation-north");
    expect(parse("the nursing home is struggling").nodeId).toBe("care-home");
  });

  it("people from numbers and words", () => {
    expect(parse("twenty people stuck at the care home").details.peopleAffected).toBe("many");
    expect(parse("about 5 people waiting at the hospital").details.peopleAffected).toBe("few");
    expect(parse("a few people at the bridge").details.peopleAffected).toBe("few");
    expect(parse("hundreds without water near the water tower").details.peopleAffected).toBe("lots");
    expect(parse("two hundred and fifty residents at the care home").details.peopleAffected).toBe("lots");
    expect(parse("bridge is closed, no one affected").details.peopleAffected).toBe("none");
  });

  it("injuries and access", () => {
    expect(parse("bridge collapsed, two people hurt").details).toMatchObject({ injuries: "yes", peopleAffected: "few" });
    expect(parse("bridge collapsed, nobody hurt").details.injuries).toBe("no");
    expect(parse("fire at the fuel depot, we can't get a fire engine in").details).toMatchObject({ access: "no", hazards: ["Fire or smoke"] });
  });

  it("how the reporter knows: seen vs second-hand", () => {
    expect(parse("I'm at the hospital and the lights are out").details.howKnown).toBe("seen");
    expect(parse("I can see smoke from the substation").details.howKnown).toBe("seen");
    expect(parse("someone told me the bridge is closed").details.howKnown).toBe("told");
    expect(parse("I heard the water pump stopped").details.howKnown).toBe("told");
    expect(parse("the water pump stopped").details.howKnown).toBeUndefined();
  });

  it("nothing matched: no service, no status, low confidence", () => {
    const d = parse("um hello is this thing on");
    expect(d.nodeId).toBeUndefined();
    expect(d.confidence).toBeLessThan(0.5);
    const e = parse("banana");
    expect(e).toMatchObject({ details: {}, note: "banana" });
    expect(e.nodeId).toBeUndefined();
    expect(e.status).toBeUndefined();
    expect(parse("").confidence).toBe(0);
  });

  it("service names never count as status words, and the note is the transcript, trimmed", () => {
    expect(parse("traffic control").status).toBeUndefined();
    const long = "the water pump has stopped ".repeat(20);
    const d = parse(long);
    expect(d.note!.length).toBeLessThanOrEqual(NOTE_MAX);
    expect(d.confidence).toBeGreaterThan(0.8);
  });
});
