import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { manchester } from "@domino/scenario";
import { App } from "../src/App";
import { TIMING } from "../src/ui/components";
import { memoryKV } from "../src/lib/kv";
import { Runtime } from "../src/lib/runtime";
import type { MeshTransport } from "../src/sync/hub";
import { CANCELLED, type SpeechRecognizer } from "../src/plugins/speech";

TIMING.stampMs = 0;
TIMING.ghostTapMs = 0;

afterEach(cleanup);

const silentRadio: MeshTransport = {
  start: async () => {},
  stop: async () => {},
  send: async () => {},
  onPeerUp: () => {},
  onPeerDown: () => {},
  onMessage: () => {},
};

/** A fake microphone: the test "speaks" by calling say(). */
function fakeRecognizer() {
  let partial: ((t: string) => void) | undefined;
  let done: ((t: string) => void) | undefined;
  let fail: ((e: Error) => void) | undefined;
  const rec: SpeechRecognizer & { say: (t: string) => Promise<void>; refuse: (msg: string) => Promise<void>; listens: number } = {
    listens: 0,
    listen(onPartial) {
      rec.listens++;
      partial = onPartial;
      return new Promise((res, rej) => {
        done = res;
        fail = rej;
      });
    },
    stop() {},
    cancel() {
      fail?.(new Error(CANCELLED));
    },
    async say(text: string) {
      await act(async () => {
        partial?.(text.split(" ").slice(0, 3).join(" "));
      });
      await act(async () => {
        done?.(text);
      });
    },
    async refuse(msg: string) {
      await act(async () => {
        fail?.(new Error(msg));
      });
    },
  };
  return rec;
}

async function setup() {
  const rt = new Runtime(memoryKV(), { deviceId: "tab1", deviceName: "Tablet 1" }, silentRadio);
  await rt.start();
  const mic = fakeRecognizer();
  render(<App rt={rt} scenario={manchester} recognizer={mic} />);
  return { rt, mic };
}
const reports = (rt: Runtime) => rt.store.events.filter((e) => e.kind === "report");

describe("Say what you see (voice report)", () => {
  it("speak, check the draft, file it: same report + details copy, ripple and receipt", async () => {
    const { rt, mic } = await setup();
    fireEvent.click(screen.getByTestId("voice-btn"));
    const sheet = screen.getByTestId("voice-sheet");
    expect(sheet.textContent).toContain("Form CD-1 · Voice report");
    expect(sheet.textContent).toContain("Listening… say what you see");
    expect(mic.listens).toBe(1);

    const said = "I'm at the north substation, it's dead, there's smoke and the wires are down, twenty people on the street";
    await mic.say(said);

    expect(screen.getByText("Is this right?")).toBeTruthy();
    expect(screen.getByTestId("voice-service").textContent).toContain("Substation North");
    expect(screen.getByTestId("voice-status").textContent).toContain("Not working");
    const chips = screen.getByTestId("voice-chips").textContent!;
    for (const c of ["Fire or smoke", "Fallen power lines", "Many (10–100)", "Seen first-hand"]) expect(chips).toContain(c);
    expect(screen.getByTestId("voice-transcript").textContent).toContain(said);
    expect(screen.queryByTestId("voice-unknown")).toBeNull();
    expect(reports(rt)).toHaveLength(0); // nothing sent until confirmed

    fireEvent.click(screen.getByRole("button", { name: "File report" }));

    const [ev, copy] = reports(rt);
    expect(ev).toMatchObject({ nodeId: "substation-north", status: "failed", deviceId: "tab1" });
    expect(ev).not.toHaveProperty("detailsFor");
    expect(copy).toMatchObject({
      nodeId: "substation-north",
      status: "failed",
      detailsFor: ev.id,
      note: said,
      details: { howKnown: "seen", hazards: ["Fallen power lines", "Fire or smoke"], peopleAffected: "many" },
    });
    expect(screen.queryByTestId("voice-sheet")).toBeNull();
    expect(screen.getByTestId("banner").textContent).toContain("Report No. 0001 filed with details");
    expect(screen.getByTestId("tile-water-pump").className).toContain("topple"); // the dominoes fall
  });

  it("Change opens the normal Form CD-1 for the matched service", async () => {
    const { rt, mic } = await setup();
    fireEvent.click(screen.getByTestId("voice-btn"));
    await mic.say("the care home is struggling");
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(screen.queryByTestId("voice-sheet")).toBeNull();
    const form = screen.getByRole("dialog", { name: "Report Care Home" });
    expect(form.textContent).toContain("Form CD-1 · Field report");
    expect(reports(rt)).toHaveLength(0);
  });

  it("says plainly when it couldn't tell, and lets the user pick", async () => {
    const { rt, mic } = await setup();
    fireEvent.click(screen.getByTestId("voice-btn"));
    await mic.say("um hello is this thing recording");
    expect(screen.getByTestId("voice-unknown").textContent).toContain("I couldn't tell which service");
    const file = screen.getByRole("button", { name: "File report" }) as HTMLButtonElement;
    expect(file.disabled).toBe(true);

    fireEvent.click(within(screen.getByTestId("voice-pick")).getByRole("button", { name: "Water Tower" }));
    fireEvent.click(within(screen.getByTestId("voice-status")).getByRole("button", { name: /Problems/ }));
    expect(file.disabled).toBe(false);
    fireEvent.click(file);
    expect(reports(rt)[0]).toMatchObject({ nodeId: "water-tower", status: "struggling" });
    expect(reports(rt)[1]).toMatchObject({ detailsFor: reports(rt)[0].id, note: "um hello is this thing recording" });
  });

  it("no microphone or offline pack: falls back to typing", async () => {
    const { rt, mic } = await setup();
    fireEvent.click(screen.getByTestId("voice-btn"));
    await mic.refuse("The offline English speech pack isn't on this device. Type what you see instead.");
    expect(screen.getByTestId("voice-problem").textContent).toContain("offline English speech pack");
    fireEvent.change(screen.getByTestId("voice-text"), { target: { value: "Water pump is fine" } });
    fireEvent.click(screen.getByRole("button", { name: "Check report" }));
    expect(screen.getByTestId("voice-service").textContent).toContain("Water Pumping Station");
    expect(screen.getByTestId("voice-status").textContent).toContain("OK");
    fireEvent.click(screen.getByRole("button", { name: "File report" }));
    expect(reports(rt)[0]).toMatchObject({ nodeId: "water-pump", status: "working" });
    expect(screen.getByTestId("banner").textContent).toContain("Water Pumping Station marked OK");
  });

  it("Cancel files nothing", async () => {
    const { rt } = await setup();
    fireEvent.click(screen.getByTestId("voice-btn"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("voice-sheet")).toBeNull();
    expect(reports(rt)).toHaveLength(0);
  });
});
