import { MAX_PHOTO_BYTES, validatePhoto } from "./schemas";

const PHOTO_TYPES = ["image/webp", "image/jpeg"] as const;
type PhotoType = (typeof PHOTO_TYPES)[number];

function encode(canvas: HTMLCanvasElement, type: PhotoType, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => {
      // Some browsers silently substitute PNG for unsupported output formats.
      resolve(blob?.type === type ? blob : null);
    }, type, quality);
  });
}

async function encodePhoto(canvas: HTMLCanvasElement, quality: number, preferred?: PhotoType) {
  const types = preferred ? [preferred, ...PHOTO_TYPES.filter((type) => type !== preferred)] : [...PHOTO_TYPES];
  for (const type of types) {
    const blob = await encode(canvas, type, quality);
    if (blob) return { blob, type };
  }
  throw new Error("This browser can’t save photos. Try another browser or save without a photo.");
}

export async function compressPhoto(file: Blob): Promise<Blob> {
  if (!file.size || !file.type.startsWith("image/")) throw new Error("Choose an image file.");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context || typeof createImageBitmap !== "function") {
    throw new Error("Photo editing isn’t supported in this browser.");
  }
  const image = await createImageBitmap(file).catch(() => {
    throw new Error("Couldn’t open this photo. Try a JPEG, PNG or WebP.");
  });
  try {
    // Redraw from the original at each size, preserving aspect ratio and orientation.
    const longest = Math.max(image.width, image.height);
    let format: PhotoType | undefined;
    for (const edge of [1200, 900, 640, 420, 280]) {
      const scale = Math.min(1, edge / longest);
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      for (const quality of [0.86, 0.68]) {
        const encoded = await encodePhoto(canvas, quality, format);
        format = encoded.type;
        if (encoded.blob.size > MAX_PHOTO_BYTES) continue;
        await validatePhoto(encoded.blob);
        return encoded.blob;
      }
    }
    throw new Error("Couldn’t reduce the photo to 250 KB. Try another image.");
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}
