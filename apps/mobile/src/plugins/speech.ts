import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

/**
 * Speech to text for "Say what you see". Native: Android's built-in on-device SpeechRecognizer
 * (offline preferred, en-GB). Web: the browser's Web Speech API if it has one. Neither ships a model.
 * Errors are plain sentences the UI can show; the UI then falls back to typing.
 */
export interface SpeechRecognizer {
  /** Listen once. Partial text goes to onPartial; resolves with the final transcript ("" if nothing heard). */
  listen(onPartial: (text: string) => void): Promise<string>;
  /** Stop listening and use what was heard so far. */
  stop(): void;
  /** Stop and throw the words away (listen() rejects with CANCELLED). */
  cancel(): void;
}

export const CANCELLED = "CANCELLED";

export interface DominoSpeechPlugin {
  start(opts: { language?: string }): Promise<{ text: string }>;
  stop(): Promise<void>;
  cancel(): Promise<void>;
  addListener(ev: "partial", fn: (e: { text: string }) => void): Promise<PluginListenerHandle>;
}

export const DominoSpeech = registerPlugin<DominoSpeechPlugin>("DominoSpeech");

class NativeRecognizer implements SpeechRecognizer {
  async listen(onPartial: (text: string) => void): Promise<string> {
    const h = await DominoSpeech.addListener("partial", (e) => onPartial(e.text));
    try {
      const r = await DominoSpeech.start({ language: "en-GB" });
      return r.text ?? "";
    } catch (e) {
      const err = e as { code?: string; message?: string };
      throw new Error(err.code === "CANCELLED" ? CANCELLED : err.message || "Voice is not available");
    } finally {
      h.remove();
    }
  }
  stop() {
    DominoSpeech.stop().catch(() => {});
  }
  cancel() {
    DominoSpeech.cancel().catch(() => {});
  }
}

// Minimal typing for the Web Speech API (not in TS's DOM lib everywhere).
interface WebSpeech {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

class WebRecognizer implements SpeechRecognizer {
  private rec?: WebSpeech;
  private cancelled = false;
  constructor(private Ctor: new () => WebSpeech) {}

  listen(onPartial: (text: string) => void): Promise<string> {
    return new Promise((resolve, reject) => {
      const rec = new this.Ctor();
      this.rec = rec;
      this.cancelled = false;
      rec.lang = "en-GB";
      rec.interimResults = true;
      rec.continuous = false;
      let text = "";
      let failed: string | undefined;
      rec.onresult = (e) => {
        text = Array.from(e.results).map((r) => r[0]?.transcript ?? "").join(" ").trim();
        onPartial(text);
      };
      rec.onerror = (e) => {
        if (e.error === "no-speech" || e.error === "aborted") return;
        failed = e.error === "not-allowed" ? "Microphone permission was not given" : e.error === "network" ? "Voice needs a speech pack this device doesn't have" : `Voice failed (${e.error})`;
      };
      rec.onend = () => {
        if (this.cancelled) reject(new Error(CANCELLED));
        else if (failed && !text) reject(new Error(failed));
        else resolve(text);
      };
      try {
        rec.start();
      } catch (e) {
        reject(new Error("Voice is not available in this browser"));
      }
    });
  }
  stop() {
    this.rec?.stop();
  }
  cancel() {
    this.cancelled = true;
    this.rec?.abort();
  }
}

class NoRecognizer implements SpeechRecognizer {
  async listen(): Promise<string> {
    throw new Error("Voice is not available on this device");
  }
  stop() {}
  cancel() {}
}

/** The best recogniser this device has. */
export function defaultRecognizer(): SpeechRecognizer {
  if (Capacitor.isNativePlatform()) return new NativeRecognizer();
  const w = typeof window === "undefined" ? undefined : (window as unknown as Record<string, unknown>);
  const Ctor = (w?.SpeechRecognition ?? w?.webkitSpeechRecognition) as (new () => WebSpeech) | undefined;
  return Ctor ? new WebRecognizer(Ctor) : new NoRecognizer();
}
