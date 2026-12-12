import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { manchester } from "@domino/scenario";
import { versionVector, type DominoEvent } from "@domino/engine";
import { App } from "../src/App";
import { memoryKV } from "../src/lib/kv";
import { Runtime } from "../src/lib/runtime";
import { TIMING } from "../src/ui/components";
import { GoThere } from "../src/ui/intel";
import type { MeshTransport } from "../src/sync/hub";

TIMING.stampMs = 0;
TIMING.ghostTapMs = 0;
afterEach(cleanup);

const silentRadio: MeshTransport = { start: async () => {}, stop: async () => {}, send: async () => {}, onPeerUp: () => {}, onPeerDown: () => {}, onMessage: () => {} };

async function setup() {
  const rt = new Runtime(memoryKV(), { deviceId: "tab1", deviceName: "Tablet 1" }, silentRadio);
  await rt.start();
  render(<App rt={rt} scenario={manchester} />);
  return rt;
}
let seq = 0;
const fromPhone = (rt: Runtime, ...evs: Omit<DominoEvent, "id" | "deviceId" | "seq" | "ts">[]) =>
  act(() => {
    rt.store.mergeIn(
      [
        { kind: "heartbeat", id: "ph:0", deviceId: "ph", seq: 0, ts: Date.now() - 100, deviceName: "Phone 1" },
        ...evs.map((e) => ({ ...e, id: `ph:${++seq}`, deviceId: "ph", seq, ts: Date.now() + seq }) as DominoEvent),
      ],
      "Phone 1",
    );
  });

describe("No Time to Lie: corroboration", () => {
  it("one second-hand report: unverified badge, hatched knock-on rows, and a one-tap check request", async () => {
    const rt = await setup();
    fromPhone(rt, { kind: "report", nodeId: "substation-north", status: "failed", details: { howKnown: "told" } } as never);
    expect(screen.getByTestId("tile-substation-north").textContent).toContain("Unverified · second-hand only");
    expect(screen.getByTestId("tile-water-pump").className).toContain("unverified");
    expect(screen.getByTestId("tile-substation-north").textContent).not.toContain("If the unverified report is true");
    expect(screen.getByTestId("alert").textContent).toContain("Unverified");
    fireEvent.click(screen.getByRole("button", { name: "Ask someone to check" }));
    expect(rt.store.events[rt.store.events.length - 1]).toMatchObject({ kind: "request", nodeId: "substation-north", deviceId: "tab1" });
  });

  it("a second device agreeing confirms it; a contradiction shows as disputed", async () => {
    const rt = await setup();
    fromPhone(rt, { kind: "report", nodeId: "hospital", status: "struggling" } as never);
    act(() => {
      rt.store.append({ kind: "report", nodeId: "hospital", status: "struggling" });
    });
    expect(screen.getByTestId("tile-hospital").textContent).toContain("Confirmed by 2 devices");
    act(() => {
      rt.store.append({ kind: "report", nodeId: "hospital", status: "working" });
    });
    expect(screen.getByTestId("tile-hospital").textContent).toContain("Disputed: Phone 1 says Problems");
  });
});

describe("Intelligence Evolved: check requests (Direction)", () => {
  it("a request from another device shows as a task; filing a report answers it", async () => {
    const rt = await setup();
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "heartbeat", id: "cr:1", deviceId: "control-room", seq: 1, ts: Date.now() - 50, deviceName: "Control room" },
          { kind: "request", id: "cr:2", deviceId: "control-room", seq: 2, ts: Date.now() - 40, nodeId: "substation-south" },
        ],
        "Base station",
      );
    });
    expect(screen.getByText(/Control room asks: please check Substation South/)).toBeTruthy(); // toast
    const task = screen.getByTestId("task-substation-south");
    expect(task.textContent).toContain("please check Substation South");
    fireEvent.click(screen.getByRole("button", { name: "Check now" }));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.queryByTestId("task-substation-south")).toBeNull();
    expect(screen.getByTestId("tasks").textContent).toContain("Answered");
    expect(screen.getByTestId("tasks").textContent).toContain("reported by You");
  });

  it("the form has 'Ask someone to check'", async () => {
    const rt = await setup();
    fireEvent.click(screen.getByTestId("tile-fuel-depot"));
    fireEvent.click(screen.getByRole("button", { name: "Ask someone to check" }));
    expect(rt.store.events[rt.store.events.length - 1]).toMatchObject({ kind: "request", nodeId: "fuel-depot" });
    expect(screen.getByTestId("task-fuel-depot").textContent).toContain("You asked");
  });
});

describe("Going Dark: Go there (offline navigation)", () => {
  const target = { name: "Water Pumping Station", sector: "water" as const, at: { lat: 53.4889, lng: -2.2426 }, vehicles: "no" as const, hazards: ["Flooding"] };
  const here = { at: { lat: 53.4808, lng: -2.2426 }, accuracy: 10, failed: false }; // ~900 m south of it

  it("shows distance, direction and an arrow that accounts for which way you face", () => {
    render(<GoThere target={target} fix={here} heading={90} onClose={() => {}} />);
    expect(screen.getByTestId("go-dist").textContent).toBe("900 m");
    expect(screen.getByText("Head north")).toBeTruthy();
    // target is due north and you face east: arrow points left (-90 degrees)
    expect(screen.getByTestId("go-arrow").getAttribute("style")).toContain("rotate(-90");
    expect(screen.getByText("Vehicles can't reach it: go on foot")).toBeTruthy();
  });

  it("works without a compass, says when you have arrived, and waits for a GPS fix", () => {
    const { unmount } = render(<GoThere target={target} fix={here} heading={null} onClose={() => {}} />);
    expect(screen.getByText(/No compass on this device/)).toBeTruthy();
    unmount();
    const r2 = render(<GoThere target={target} fix={{ at: target.at, accuracy: 8, failed: false }} heading={0} onClose={() => {}} />);
    expect(screen.getByTestId("go-arrived")).toBeTruthy();
    r2.unmount();
    render(<GoThere target={target} fix={{ at: null, failed: false }} heading={null} onClose={() => {}} />);
    expect(screen.getByText(/Finding your position/)).toBeTruthy();
  });

  it("a located report in the Reports log has a Go there button", async () => {
    const rt = await setup();
    fromPhone(rt, { kind: "report", nodeId: "water-pump", status: "failed", details: { howKnown: "seen", location: { lat: 53.47, lng: -2.234, accuracyM: 12 } } } as never);
    fireEvent.click(screen.getByTestId("reports-btn"));
    fireEvent.click(screen.getByRole("button", { name: "📍 Go there" }));
    expect(screen.getByTestId("go-there").textContent).toContain("Water Pumping Station");
  });
});

describe("delivery receipts", () => {
  const phoneHeartbeat = (rt: Runtime) =>
    act(() => {
      rt.store.mergeIn([{ kind: "heartbeat", id: `ph:${++seq}`, deviceId: "ph", seq, ts: Date.now(), deviceName: "Phone 1", seen: versionVector(rt.store.events) } as DominoEvent], "Phone 1");
    });

  it("banner: 'Saved on this device' when alone, then '✓ Phone 1' once the phone's heartbeat says it has it", async () => {
    const rt = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "OK" }));
    expect(screen.getByTestId("banner").textContent).toContain("Saved on this device · will send when someone is nearby");
    phoneHeartbeat(rt);
    expect(screen.getByTestId("banner").textContent).toContain("✓ Phone 1");
  });

  it("a log card shows 'Reached: ✓ Phone 1'", async () => {
    const rt = await setup();
    act(() => { rt.store.append({ kind: "report", nodeId: "hospital", status: "struggling" }); });
    phoneHeartbeat(rt);
    fireEvent.click(screen.getByTestId("reports-btn"));
    expect(screen.getByTestId("reports-log").textContent).toContain("Reached: ✓ Phone 1");
  });

  it("Runtime heartbeats carry `seen`", async () => {
    const rt = await setup();
    const hb = rt.store.events.find((e) => e.kind === "heartbeat");
    expect(hb).toMatchObject({ kind: "heartbeat", seen: expect.any(Object) });
  });
});

describe("SITREP", () => {
  it("Reports log -> SITREP shows the DOWN line after a failure; Copy uses the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const rt = await setup();
    act(() => { rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" }); });
    fireEvent.click(screen.getByTestId("reports-btn"));
    fireEvent.click(screen.getByTestId("sitrep-btn"));
    const card = screen.getByTestId("sitrep");
    expect(card.textContent).toContain("SITREP");
    expect(card.textContent).toContain("DOWN (3): Substation North");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Copy" })); });
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("FIX FIRST: Substation North"));
  });
});

describe("backup gauge and Why? chain", () => {
  it("a service on backup shows a draining gauge; a failed one does not", async () => {
    const rt = await setup();
    act(() => { rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" }); });
    const g = screen.getByTestId("gauge-telecom-exchange");
    expect(Number(g.getAttribute("aria-valuenow"))).toBeGreaterThan(90);
    expect(screen.queryByTestId("gauge-water-pump")).toBeNull();
    expect(screen.queryByTestId("gauge-substation-north")).toBeNull();
  });

  it("the form explains a knock-on failure: Substation North → Water Pumping Station → Water Tower", async () => {
    const rt = await setup();
    act(() => { rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" }); });
    fireEvent.click(screen.getByTestId("tile-water-tower"));
    expect(screen.getByTestId("ctx-why").textContent).toContain("Substation North → Water Pumping Station → Water Tower");
  });

  it("no Why? box when nothing upstream is wrong", async () => {
    await setup();
    fireEvent.click(screen.getByTestId("tile-water-tower"));
    expect(screen.queryByTestId("ctx-why")).toBeNull();
  });
});
