import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { buildSitrep, CONTROL_ROOM, type DominoEvent } from "@domino/engine";
import { buildMock } from "@domino/mock";
import { SitrepModal } from "../src/components/Panels";
import { reachedText } from "../src/data/reports";
import type { DominoView } from "../src/data/useDominoState";

afterEach(cleanup);
const NOW = Date.UTC(2026, 11, 12, 15, 0);
const view = (): DominoView => ({ ...buildMock("substation", NOW), now: NOW, source: "mock" });

describe("dashboard SITREP", () => {
  it("the SITREP modal shows the same text the engine builds, and Copy puts it on the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const v = view();
    render(<SitrepModal view={v} onClose={() => {}} />);
    const expected = buildSitrep(v.scenario, v.events, v.now).text;
    expect(screen.getByRole("dialog", { name: "Situation report" }).querySelector("pre")!.textContent).toBe(expected);
    expect(expected).toContain("DOWN (");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy" })); });
    expect(writeText).toHaveBeenCalledWith(expected);
    expect(screen.getByRole("button", { name: "Copied ✓" })).toBeTruthy();
  });

  it("Escape closes it", () => {
    const onClose = vi.fn();
    render(<SitrepModal view={view()} onClose={onClose} />);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });
});

describe("dashboard delivery receipts", () => {
  const hb = (deviceId: string, seen?: Record<string, number>): DominoEvent =>
    ({ kind: "heartbeat", id: `${deviceId}:9`, deviceId, seq: 9, ts: NOW - 1000, deviceName: deviceId, ...(seen ? { seen } : {}) });
  const rep: DominoEvent = { kind: "report", id: "t1:1", deviceId: "t1", seq: 1, ts: NOW - 5000, nodeId: "hospital", status: "failed" };

  it("counts the control room plus every device whose latest heartbeat says it has the report", () => {
    expect(reachedText("t1:1", [rep, hb("t1"), hb("p1", { t1: 1 }), hb("t2", { t1: 0 })], NOW)).toBe("Reached 2 of 3 devices");
  });

  it("the control room alone: Reached 1 of 1 device; the creator never counts", () => {
    expect(reachedText("t1:1", [rep, hb("t1")], NOW)).toBe("Reached 1 of 1 device");
    expect(CONTROL_ROOM).toBe("control-room");
  });
});
