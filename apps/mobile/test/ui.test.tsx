import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { manchester } from "@domino/scenario";
import { App } from "../src/App";
import { TIMING } from "../src/ui/components";

TIMING.stampMs = 0; // no stamp delay in tests
TIMING.ghostTapMs = 0; // tests tap faster than people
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
    // the details form opens by itself, already filed; the ripple waits until it closes
    expect(rt.store.events.find((e) => e.kind === "report")).toMatchObject({ nodeId: "substation-north", status: "failed" });
    expect(screen.getByRole("dialog", { name: "Add details" }).textContent).toContain("Filed: Not working");
    expect(screen.getByTestId("tile-substation-north").className).not.toContain("topple");
    fireEvent.click(screen.getByRole("button", { name: "Skip, I'm done" }));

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
    expect(banner).toContain("Saved on this device · will send when someone is nearby");
    expect(banner).not.toMatch(/\d+:\d\d:\d\d/); // no stopwatch digits
  });

  it("undo restores the previous status by appending, never editing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    fireEvent.click(screen.getByRole("button", { name: "Skip, I'm done" }));
    expect(label("hospital")).toBe("City Hospital: Problems");
    const before = rt.store.events.length;
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(rt.store.events.length).toBe(before + 1);
    expect(label("hospital")).toBe("City Hospital: OK");
  });

  it("the form explains the stakes: last report, what it runs on, what stops if it stops", async () => {
    const { rt } = await setup();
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
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    // a knock-on failure names its cause in plain words, never an internal id
    act(() => {
      rt.store.append({ kind: "report", nodeId: "substation-north", status: "failed" });
    });
    fireEvent.click(screen.getByTestId("tile-water-pump"));
    expect(screen.getByTestId("ctx-last").textContent).toContain("No supply from Substation North");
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

  it("details come after filing and are linked to the original report", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    expect(screen.getByRole("dialog", { name: "Add details" })).toBeTruthy(); // opens by itself
    const original = rt.store.events.find((e) => e.kind === "report")!;

    fireEvent.click(screen.getByRole("button", { name: "I can see it myself" }));
    // two quick taps in the same tick must both stick
    act(() => {
      screen.getByRole("button", { name: "Flooding" }).click();
      screen.getByRole("button", { name: "Road blocked" }).click();
    });
    fireEvent.click(screen.getByRole("button", { name: "Many (10–100)" }));
    expect(screen.getByText("Is the generator running?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    const reports = rt.store.events.filter((e) => e.kind === "report");
    expect(reports.length).toBe(2);
    expect(reports[1]).toMatchObject({
      status: "struggling",
      detailsFor: original.id,
      note: "Flooding, Road blocked",
      details: { howKnown: "seen", hazards: ["Flooding", "Road blocked"], peopleAffected: "many" },
    });
    // what the person reported wins on the row
    expect(label("hospital")).toBe("City Hospital: Problems");
    expect(screen.getByTestId("tile-hospital").textContent).toContain("Flooding, Road blocked");
  });

  it("Skip adds nothing; Save with nothing chosen adds nothing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));

    fireEvent.click(screen.getByRole("button", { name: "Skip, I'm done" }));
    expect(screen.getByTestId("banner").textContent).toContain("Report No. 0001 filed.");
    // filing again and saving with nothing chosen also adds nothing
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(rt.store.events.filter((e) => e.kind === "report").length).toBe(2); // two filings, no detail copies
    expect(rt.store.events.some((e) => e.kind === "report" && e.detailsFor)).toBe(false);
  });

  it("reports log: one card per report with details folded in, and how each one arrived", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("tile-hospital"));
    fireEvent.click(screen.getByRole("button", { name: "Problems" }));

    fireEvent.click(screen.getByRole("button", { name: "Fire or smoke" }));
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "heartbeat", id: "ph:1", deviceId: "ph", seq: 1, ts: Date.now(), deviceName: "Phone 1" },
          { kind: "report", id: "ph:2", deviceId: "ph", seq: 2, ts: Date.now(), nodeId: "mast-b", status: "failed", details: { howKnown: "told", injuries: "yes" } },
        ],
        "Phone 1",
      );
    });
    expect(screen.getByTestId("reports-btn").textContent).toContain("1 new");
    fireEvent.click(screen.getByTestId("reports-btn"));
    const log = screen.getByTestId("reports-log");
    expect(log.querySelectorAll(".log-card").length).toBe(2); // details folded into the hospital card
    const phone = screen.getByTestId("log-ph:2").textContent!;
    expect(phone).toContain("Received directly from Phone 1 (no internet)");
    expect(phone).toContain("Second-hand");
    expect(phone).toContain("Hurt: Yes");
    const mine = log.querySelector(".log-card:not([data-testid='log-ph:2'])")!.textContent!;
    expect(mine).toContain("Filed on this tablet");
    expect(mine).toContain("Fire or smoke");
    fireEvent.click(screen.getByRole("button", { name: /^From others/ }));
    expect(log.querySelectorAll(".log-card").length).toBe(1);
    fireEvent.click(screen.getByRole("button", { name: "Close reports" }));
    expect(screen.getByTestId("reports-btn").textContent).not.toContain("new");
  });

  it("the form links to all reports for that service", async () => {
    const { rt } = await setup();
    act(() => {
      rt.store.append({ kind: "report", nodeId: "water-pump", status: "struggling" });
      rt.store.append({ kind: "report", nodeId: "hospital", status: "struggling" });
    });
    fireEvent.click(screen.getByTestId("tile-water-pump"));
    fireEvent.click(screen.getByRole("button", { name: "See all 1 →" }));
    expect(screen.getByTestId("reports-log").querySelectorAll(".log-card").length).toBe(1);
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
    // the same tap must not fall through and open the service underneath (ghost tap)
    TIMING.ghostTapMs = 500;
    fireEvent.click(screen.getByTestId("tile-substation-south"));
    expect(screen.queryByRole("dialog", { name: /Report/ })).toBeNull();
    TIMING.ghostTapMs = 0;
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

describe("details form with camera and GPS", () => {
  it("adds a photo and a location when available", async () => {
    const { DetailsSheet } = await import("../src/ui/reports");
    const node = manchester.nodes.find((n) => n.id === "care-home")!;
    let saved: unknown;
    const tinyJpeg = "data:image/jpeg;base64," + "A".repeat(1000);
    render(
      <DetailsSheet
        node={node}
        number={3}
        capture={{ photo: async () => tinyJpeg, locate: async () => ({ lat: 53.48071, lng: -2.23743, accuracyM: 12 }) }}
        onSave={(d) => (saved = d)}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByText("53.48071, -2.23743 (±12 m)")).toBeTruthy();
    expect(screen.getByText("Are there backup supplies left?")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Take a photo/ }));
    expect(await screen.findByTestId("photo-preview")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(saved).toMatchObject({ photo: tinyJpeg, details: { location: { lat: 53.48071, lng: -2.23743, accuracyM: 12 } } });
  });

  it("no GPS fix: location is simply left out", async () => {
    const { DetailsSheet } = await import("../src/ui/reports");
    let saved: Record<string, unknown> = {};
    render(
      <DetailsSheet
        node={manchester.nodes[0]}
        number={1}
        capture={{ photo: async () => null, locate: async () => null }}
        onSave={(d) => (saved = d as Record<string, unknown>)}
        onClose={() => {}}
      />,
    );
    expect(await screen.findByText("No GPS fix here.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save details" }));
    expect(saved).toEqual({});
  });
});

describe("reports badge", () => {
  it("ignores reports from before the last demo reset", async () => {
    const kv = memoryKV();
    const rt = new Runtime(kv, { deviceId: "tab1", deviceName: "Tablet 1" }, silentRadio);
    await rt.start();
    render(<App rt={rt} scenario={manchester} />);
    const t = Date.now();
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "report", id: "ph:1", deviceId: "ph", seq: 1, ts: t - 5000, nodeId: "mast-b", status: "failed" },
          { kind: "reset", id: "ph:2", deviceId: "ph", seq: 2, ts: t - 4000, scenarioId: manchester.id },
          { kind: "report", id: "ph:3", deviceId: "ph", seq: 3, ts: t - 3000, nodeId: "hospital", status: "struggling" },
        ],
        "Phone 1",
      );
    });
    expect(screen.getByTestId("reports-btn").textContent).toContain("1 new");
    // a report plus its details copy is still one new report
    act(() => {
      rt.store.mergeIn(
        [
          { kind: "report", id: "ph:4", deviceId: "ph", seq: 4, ts: t - 2000, nodeId: "fuel-depot", status: "struggling" },
          { kind: "report", id: "ph:5", deviceId: "ph", seq: 5, ts: t - 1000, nodeId: "fuel-depot", status: "struggling", detailsFor: "ph:4", note: "No fuel" },
        ],
        "Phone 1",
      );
    });
    expect(screen.getByTestId("reports-btn").textContent).toContain("2 new");
    rt.stop();
  });
});

describe("self-correcting predictions (learned from the field)", () => {
  it("learns how long backups really last and updates every prediction, in plain words", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { rt } = await setup();
    const MIN = 60_000;
    const t0 = Date.now();
    const ev = (seq: number, ts: number, body: object) => ({ id: `ph:${seq}`, deviceId: "ph", seq, ts, ...body }) as never;
    act(() => {
      rt.store.mergeIn(
        [
          // first outage: the care home ran out 42 min after the substation, the exchange after 58 min
          ev(1, t0 - 110 * MIN, { kind: "report", nodeId: "substation-north", status: "failed" }),
          ev(2, t0 - 68 * MIN, { kind: "report", nodeId: "care-home", status: "failed" }),
          ev(3, t0 - 52 * MIN, { kind: "report", nodeId: "telecom-exchange", status: "failed" }),
          ev(4, t0 - 8 * MIN, { kind: "restored", nodeId: "substation-north" }),
          // fixed recently (fresh reports), then it goes again just now
          ev(5, t0 - 1 * MIN, { kind: "report", nodeId: "substation-north", status: "failed" }),
        ],
        "Phone 1",
      );
    });
    // one toast per lesson
    expect(screen.getAllByText("Learned from the field: Care Home lasts about 50 minutes, not 1 hour. Predictions updated.")).toHaveLength(1);
    expect(screen.getAllByText("Learned from the field: Telephone Exchange lasts about 1 hour, not 2 hours. Predictions updated.")).toHaveLength(1);
    act(() => vi.advanceTimersByTime(10_000)); // ripple and toasts done
    vi.useRealTimers();

    // care home: learned 51 min (mean of the plan's 60 and the 42 seen), not 60
    const care = screen.getByTestId("tile-care-home").textContent!;
    expect(care).toContain("Backup supplies · 50 minutes left");
    expect(care).toContain("Learned: lasts ~51 min, not 60 min");
    expect(screen.getByTestId("alert").textContent).toContain("Care Home may stop working in about 50 minutes");
    // exchange learned 89 min (not 120), so the control room that runs on it is now due sooner: 89 + 360 min
    expect(screen.getByTestId("tile-telecom-exchange").textContent).toContain("Learned: lasts ~89 min, not 2 hours");
    expect(screen.getByTestId("tile-control-room").textContent).toContain("Generator · 7 hours left");
    // services with nothing learned carry no tag
    expect(screen.getByTestId("tile-hospital").textContent).not.toContain("Learned");

    // the form explains it too
    fireEvent.click(screen.getByTestId("tile-care-home"));
    expect(screen.getByRole("dialog", { name: "Report Care Home" }).textContent).toContain(
      "If cut off: lasts about 50 minutes on its backup supplies (learned from the field; was about 1 hour)",
    );

    // nothing new learned: no repeat toast
    act(() => {
      rt.store.mergeIn([ev(6, Date.now(), { kind: "heartbeat", deviceName: "Phone 1" })], "Phone 1");
    });
    expect(screen.queryAllByText(/Learned from the field/)).toHaveLength(0);
  });
});
