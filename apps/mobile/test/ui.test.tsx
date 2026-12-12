import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
afterEach(cleanup);
import { manchester } from "@domino/scenario";
import { App } from "../src/App";
import { memoryKV } from "../src/lib/kv";
import { Runtime } from "../src/lib/runtime";
import type { MeshTransport } from "../src/sync/hub";

const silentRadio: MeshTransport = {
  start: async () => {},
  stop: async () => {},
  send: async () => {},
  onPeerUp: () => {},
  onPeerDown: () => {},
  onMessage: () => {},
};

async function setup() {
  const kv = memoryKV();
  const rt = new Runtime(kv, { deviceId: "tab1", deviceName: "Tablet 1" }, silentRadio);
  await rt.start();
  const view = render(<App rt={rt} scenario={manchester} />);
  return { rt, kv, view };
}

describe("field app", () => {
  it("files a report in 3 taps with no typing, and shows what happens next", async () => {
    const { rt } = await setup();
    expect(screen.getAllByText("Working").length).toBe(manchester.nodes.length);

    // tap 1: tile, tap 2: optional extra skipped, tap 3: Failed
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: "Failed" }));

    const report = rt.store.events.find((e) => e.kind === "report")!;
    expect(report).toMatchObject({ nodeId: "substation-north", status: "failed", deviceId: "tab1" });

    expect(screen.getByTestId("tile-substation-north").getAttribute("aria-label")).toBe("Substation North: Failed");
    expect(screen.getByTestId("tile-water-pump").getAttribute("aria-label")).toBe("Water Pumping Station: Failed");
    expect(screen.getByTestId("tile-mast-a").getAttribute("aria-label")).toBe("Mobile Mast A: At risk");

    const banner = screen.getByTestId("banner").textContent!;
    expect(banner).toContain("Substation North failed.");
    expect(banner).toContain("Care Home goes down in about 1 hour");
    expect(banner).toContain("Fix this first: Substation North");
    expect(banner).toContain("Will send to other devices when nearby");

    expect(screen.getByTestId("countdowns").textContent).toContain("Telephone Exchange");
    expect(screen.getByText("Fix this first")).toBeTruthy();
  });

  it("undo restores the previous status by appending, never editing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Struggling" }));
    const before = rt.store.events.length;
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(rt.store.events.length).toBe(before + 1);
    expect(screen.getByTestId("tile-hospital").getAttribute("aria-label")).toBe("City Hospital: Working");
  });

  it("extras: backup running and a quick note go into the report", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    fireEvent.click(screen.getByRole("button", { name: "Flooded" }));
    fireEvent.click(screen.getByRole("button", { name: "Working" }));
    const r = rt.store.events.find((e) => e.kind === "report");
    expect(r).toMatchObject({ backupRunning: true, note: "Flooded", status: "working" });
    expect(screen.getByTestId("tile-hospital").getAttribute("aria-label")).toBe("City Hospital: At risk");
  });

  it("what-if mode changes the view but reports nothing", async () => {
    const { rt } = await setup();
    const before = rt.store.events.length;
    fireEvent.click(screen.getByRole("button", { name: "What if…" }));
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    expect(screen.getByTestId("tile-water-pump").getAttribute("aria-label")).toBe("Water Pumping Station: Failed");
    expect(rt.store.events.length).toBe(before);
    fireEvent.click(screen.getByRole("button", { name: "Exit what-if" }));
    expect(screen.getByTestId("tile-water-pump").getAttribute("aria-label")).toBe("Water Pumping Station: Working");
  });

  it("long-press on the title offers demo reset, which clears everything", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rt } = await setup();
    rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" });
    fireEvent.pointerDown(screen.getByTestId("title"));
    act(() => vi.advanceTimersByTime(1300));
    fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    expect(rt.store.events[rt.store.events.length - 1].kind).toBe("reset");
    expect(screen.getByTestId("tile-substation-north").getAttribute("aria-label")).toBe("Substation North: Working");
    vi.useRealTimers();
  });

  it("restored after failed brings services back", async () => {
    const { rt } = await setup();
    act(() => {
      rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" });
    });
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: /Repaired/ }));
    expect(screen.getByTestId("tile-water-pump").getAttribute("aria-label")).toBe("Water Pumping Station: Working");
  });

  it("remote reports flash and toast with the sender's name", async () => {
    const { rt } = await setup();
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "heartbeat", id: "ph:1", deviceId: "ph", seq: 1, ts: Date.now(), deviceName: "Phone 1" },
          { kind: "report", id: "ph:2", deviceId: "ph", seq: 2, ts: Date.now(), nodeId: "mast-b", status: "failed" },
        ],
        "Phone 1",
      );
    });
    expect(screen.getByText(/Received from Phone 1: Mobile Mast B: Failed/)).toBeTruthy();
    expect(screen.getByTestId("tile-mast-b").className).toContain("flash");
  });

  it("persists across restart (same storage)", async () => {
    const { rt, kv, view } = await setup();
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: "Failed" }));
    await rt.store.flush();
    rt.stop();
    view.unmount();
    const rt2 = new Runtime(kv, rt.store.identity, silentRadio);
    await rt2.start();
    render(<App rt={rt2} scenario={manchester} />);
    expect(screen.getByTestId("tile-substation-north").getAttribute("aria-label")).toBe("Substation North: Failed");
    rt2.stop();
  });
});
