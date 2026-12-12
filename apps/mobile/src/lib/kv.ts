import { Preferences } from "@capacitor/preferences";

/** Tiny key-value storage interface so the store can be tested without Capacitor. */
export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

/** On Android this is SharedPreferences; in a browser it is localStorage. Survives app restarts. */
export const capacitorKV: KV = {
  async get(key) {
    return (await Preferences.get({ key })).value;
  },
  async set(key, value) {
    await Preferences.set({ key, value });
  },
  async remove(key) {
    await Preferences.remove({ key });
  },
};

export function memoryKV(init: Record<string, string> = {}): KV & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    async get(k) {
      return k in data ? data[k] : null;
    },
    async set(k, v) {
      data[k] = v;
    },
    async remove(k) {
      delete data[k];
    },
  };
}
