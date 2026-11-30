/** Resizes a photo in the browser to at most `max` px on its long side, as JPEG (plan: about 1 600 px). */
export async function resizeImage(file: File, max = 1600, quality = 0.82): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Format de photo illisible par ce navigateur (essayez JPEG ou PNG)");
  }
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale), h = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Conversion impossible"))), "image/jpeg", quality));
}

/** "150 000 000" or "150000000" → 150000000; empty → null. */
export function parseAmount(s: string): number | null {
  const digits = s.replace(/[^\d]/g, "");
  return digits ? Number(digits) : null;
}
