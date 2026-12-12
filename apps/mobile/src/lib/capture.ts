import { Camera, CameraResultType, CameraSource } from "@capacitor/camera";

/**
 * Photos travel device-to-device over Bluetooth with no internet, inside one
 * Nearby payload (32 KB max). So every photo is shrunk on the device until its
 * data URL is under this many characters.
 */
export const MAX_PHOTO_CHARS = 20_000;

/** Take (or pick) a photo and shrink it to fit the mesh. Returns null if cancelled. */
export async function takePhoto(): Promise<string | null> {
  try {
    const shot = await Camera.getPhoto({
      resultType: CameraResultType.DataUrl,
      source: CameraSource.Prompt, // camera or gallery
      quality: 70,
      width: 1024,
      correctOrientation: true,
      webUseInput: true, // browser fallback: a plain file picker
      promptLabelHeader: "Add a photo",
      promptLabelPhoto: "Choose from gallery",
      promptLabelPicture: "Take a photo",
    });
    return shot.dataUrl ? await shrinkPhoto(shot.dataUrl) : null;
  } catch {
    return null; // cancelled or no camera: photos are optional
  }
}

/** Re-encode smaller and smaller until it fits MAX_PHOTO_CHARS. */
export async function shrinkPhoto(dataUrl: string, maxChars = MAX_PHOTO_CHARS): Promise<string | null> {
  const img = await loadImage(dataUrl);
  for (const width of [480, 400, 320, 260, 200]) {
    for (const q of [0.6, 0.45, 0.3]) {
      const out = encode(img, width, q);
      if (out && out.length <= maxChars) return out;
    }
  }
  return null;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = src;
  });
}

function encode(img: HTMLImageElement, width: number, quality: number): string | null {
  const scale = Math.min(1, width / img.naturalWidth);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.naturalWidth * scale);
  canvas.height = Math.round(img.naturalHeight * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", quality);
}

export interface Fix {
  lat: number;
  lng: number;
  accuracyM?: number;
}

/** GPS works with no internet. Gives up quietly after a few seconds (indoors, no fix). */
export function getLocation(timeoutMs = 8000): Promise<Fix | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) =>
        resolve({
          lat: Math.round(p.coords.latitude * 1e5) / 1e5,
          lng: Math.round(p.coords.longitude * 1e5) / 1e5,
          accuracyM: Math.round(p.coords.accuracy),
        }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 60_000 },
    );
  });
}

/** "53.48071, -2.23743 (±12 m)" */
export function fmtFix(f: Fix): string {
  return `${f.lat.toFixed(5)}, ${f.lng.toFixed(5)}${f.accuracyM ? ` (±${f.accuracyM} m)` : ""}`;
}
