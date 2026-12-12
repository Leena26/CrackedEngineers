import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { manchester } from "@domino/scenario";
import { App } from "../src/App";
import { TIMING } from "../src/ui/components";

TIMING.stampMs = 0; // no stamp delay in tests
import { memoryKV } from "../src/lib/kv";
import { Runtime } from "../src/lib/runtime";
import type { MeshTransport } from "../src/sync/hub";

afterEach(cleanup);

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
const label = (id: string) => screen.getByTestId(`tile-${id}`).getAttribute("aria-label");

describe("field app (lay user)", () => {
  it("starts calm: everything OK, one green message, grouped under plain headings", async () => {
    await setup();
    expect(screen.getByTestId("alert").textContent).toContain("All services OK");
    for (const n of manchester.nodes) expect(label(n.id)).toBe(`${n.name}: OK`);
    for (const h of ["Power", "Water", "Health & care", "Phones", "Roads & fuel", "Council"]) expect(screen.getByText(h)).toBeTruthy();
    // no analyst jargon on the tablet
    const text = document.body.textContent!;
    for (const jargon of ["node", "dependency", "Weak spots", "What if", "cascade", "At risk", "lost its supply"]) expect(text).not.toContain(jargon);
  });

  it("files a report in 3 taps and tells the user what it means in plain words", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: "Not working" }));

    // domino ripple: the knock-on services have not fallen yet...
    expect(label("water-pump")).toBe("Water Pumping Station: OK");
    expect(screen.getByTestId("tile-water-pump").className).toContain("topple");
    // ...then they fall one by one, and the animation clears
    act(() => vi.advanceTimersByTime(7_000)); // ripple done, banner (10 s) still showing
    expect(screen.getByTestId("tile-water-pump").className).not.toContain("topple");
    vi.useRealTimers();

    expect(rt.store.events.find((e) => e.kind === "report")).toMatchObject({ nodeId: "substation-north", status: "failed", deviceId: "tab1" });
    expect(label("substation-north")).toBe("Substation North: Not working");
    expect(label("water-pump")).toBe("Water Pumping Station: Not working");
    expect(label("mast-a")).toBe("Mobile Mast A: On backup");
    expect(screen.getByTestId("tile-water-pump").textContent).toContain("No supply from Substation North");
    expect(screen.getByTestId("tile-care-home").textContent).toContain("Backup supplies · 1 hour left");

    const alert = screen.getByTestId("alert").textContent!;
    expect(alert).toContain("Care Home may stop working in about 1 hour");
    expect(alert).toContain("Because Substation North is not working");

    const banner = screen.getByTestId("banner").textContent!;
    expect(banner).toContain("Because Substation North is not working, Care Home may stop in about 1 hour");
    expect(banner).toContain("shared with other devices when they are nearby");
    expect(banner).not.toMatch(/\d+:\d\d:\d\d/); // no stopwatch digits
  });

  it("undo restores the previous status by appending, never editing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    expect(label("hospital")).toBe("City Hospital: Problems");
    const before = rt.store.events.length;
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(rt.store.events.length).toBe(before + 1);
    expect(label("hospital")).toBe("City Hospital: OK");
  });

  it("the form explains the stakes: last report, what it runs on, what stops if it stops", async () => {
    await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    expect(screen.getByText(/Form CD-1/)).toBeTruthy();
    expect(screen.getByText("No. 0001")).toBeTruthy();
    const runsOn = screen.getByTestId("ctx-runs-on").textContent!;
    expect(runsOn).toContain("Substation North or Substation South");
    expect(runsOn).toContain("Water Tower");
    expect(runsOn).toContain("If cut off: lasts about 12 hours on its generator");
    expect(screen.getByTestId("ctx-keeps").textContent).toContain("Nothing else depends on it");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));

    fireEvent.click(screen.getByTestId("tile-substation-north"));
    const keeps = screen.getByTestId("ctx-keeps").textContent!;
    expect(keeps).toMatch(/1\d more services go down|\d more services go down/);
    expect(keeps).toContain("Water Pumping Station"); // soonest first
    expect(keeps).toContain("more");
    expect(screen.getByTestId("ctx-runs-on").textContent).toContain("The national grid");
  });

  it("last report shows who sent it, including other devices", async () => {
    const { rt } = await setup();
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "heartbeat", id: "ph:1", deviceId: "ph", seq: 1, ts: Date.now(), deviceName: "Phone 1" },
          { kind: "report", id: "ph:2", deviceId: "ph", seq: 2, ts: Date.now(), nodeId: "mast-b", status: "struggling", note: "Flooded" },
        ],
        "Phone 1",
      );
    });
    fireEvent.click(screen.getByTestId("tile-mast-b"));
    const last = screen.getByTestId("ctx-last").textContent!;
    expect(last).toContain("Problems");
    expect(last).toContain("Phone 1");
    expect(last).toContain("Flooded");
  });

  it("details come after filing: note and backup are added as a fuller copy of the report", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    expect(screen.getByTestId("banner").textContent).toContain("Report No. 0001 filed");
    fireEvent.click(screen.getByRole("button", { name: "Add details" }));
    fireEvent.click(screen.getByRole("button", { name: "Flooded" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    expect(screen.getByText("Is the generator running?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    const reports = rt.store.events.filter((e) => e.kind === "report");
    expect(reports.length).toBe(2);
    expect(reports[1]).toMatchObject({ status: "struggling", note: "Flooded", backupRunning: true });
    // what the person reported wins: Problems + their note, with the time left
    expect(label("hospital")).toBe("City Hospital: Problems");
    expect(screen.getByTestId("tile-hospital").textContent).toContain("Flooded · Generator · 12 hours left");
  });

  it("'Don't know' for the backup adds nothing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    fireEvent.click(screen.getByRole("button", { name: "Add details" }));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(rt.store.events.filter((e) => e.kind === "report").length).toBe(1);
  });

  it("with the stamp on, the report is filed after the REPORTED stamp shows", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    TIMING.stampMs = 700;
    try {
      const { rt } = await setup();
      fireEvent.click(screen.getByTestId("tile-care-home"));
      fireEvent.click(screen.getByRole("button", { name: "Not working" }));
      expect(screen.getByTestId("filed-stamp").textContent).toContain("Reported");
      expect(rt.store.events.some((e) => e.kind === "report")).toBe(false);
      act(() => vi.advanceTimersByTime(800));
      expect(rt.store.events.some((e) => e.kind === "report")).toBe(true);
      expect(screen.queryByTestId("filed-stamp")).toBeNull();
    } finally {
      TIMING.stampMs = 0;
      vi.useRealTimers();
    }
  });

  it("long-press on the title opens demo controls; reset clears everything", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rt } = await setup();
    act(() => {
      rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" });
    });
    fireEvent.pointerDown(screen.getByTestId("title"));
    act(() => vi.advanceTimersByTime(1300));
    fireEvent.click(screen.getByRole("button", { name: "Reset demo (all devices)" }));
    expect(rt.store.events[rt.store.events.length - 1].kind).toBe("reset");
    expect(label("substation-north")).toBe("Substation North: OK");
    vi.useRealTimers();
  });

  it("'It's been fixed' brings services back", async () => {
    const { rt } = await setup();
    act(() => {
      rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" });
    });
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: "It's been fixed" }));
    expect(label("water-pump")).toBe("Water Pumping Station: OK");
    expect(screen.getByTestId("alert").textContent).toContain("All services OK");
  });

  it("reports from other devices show who sent them and highlight the service", async () => {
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
    expect(screen.getByText("Phone 1 reported: Mobile Mast B Not working")).toBeTruthy();
    expect(screen.getByTestId("tile-mast-b").className).toContain("flash");
  });

  it("connection status is one plain sentence", async () => {
    await setup();
    expect(screen.getByTestId("conn").textContent).toMatch(/^(Online|No internet) · Looking for nearby devices…$/);
  });

  it("persists across restart (same storage)", async () => {
    const { rt, kv, view } = await setup();
    fireEvent.click(screen.getByTestId("tile-substation-north"));
    fireEvent.click(screen.getByRole("button", { name: "Not working" }));
    await rt.store.flush();
    rt.stop();
    view.unmount();
    const rt2 = new Runtime(kv, rt.store.identity, silentRadio);
    await rt2.start();
    render(<App rt={rt2} scenario={manchester} />);
    expect(label("substation-north")).toBe("Substation North: Not working");
    rt2.stop();
  });
});

describe("backup wording", () => {
  it("every backup label in the scenario gets a grammatical question and phrase", async () => {
    const { backupQuestion, backupLine } = await import("../src/ui/format");
    for (const n of manchester.nodes.filter((n) => n.bufferMinutes > 0)) {
      expect(backupQuestion(n.bufferLabel)).not.toBe("Is the backup working?");
      expect(backupLine(n.bufferLabel, n.bufferMinutes)).toMatch(/^If cut off: lasts about \d+ (hours?|minutes) on its /);
    }
  });
});
