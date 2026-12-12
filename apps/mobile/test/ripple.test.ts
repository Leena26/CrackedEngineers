import { describe, expect, it } from "vitest";
import { manchester } from "@domino/scenario";
import type { DominoEvent } from "@domino/engine";
import { rippleOrder } from "../src/ui/ripple";

const T = 1_700_000_000_000;
const fail = (nodeId: string, ts = T): DominoEvent => ({ kind: "report", id: `d:${nodeId}`, deviceId: "d", seq: 1, ts, nodeId, status: "failed" });

describe("domino ripple order", () => {
  it("starts at the reported service, then falls in order of failure time", () => {
    const order = rippleOrder(manchester, [fail("substation-north")], "substation-north", T);
    expect(order[0]).toBe("substation-north");
    // immediate failures (no backup) fall first, longest backups last
    expect(order.slice(1, 3).sort()).toEqual(["road-bridge", "water-pump"]);
    expect(order[order.length - 1]).toBe("hospital");
    expect(order).not.toContain("substation-south");
    expect(new Set(order).size).toBe(order.length);
  });

  it("a service nothing depends on topples alone", () => {
    expect(rippleOrder(manchester, [fail("care-home")], "care-home", T)).toEqual(["care-home"]);
  });
});
