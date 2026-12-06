export interface CompressedImageResult {
  dataUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
}

const MAX_DIMENSION = 1400;
const MAX_TARGET_BYTES = 2.5 * 1024 * 1024; // 2.5 MB

function estimateBase64Bytes(dataUrl: string): number {
  const idx = dataUrl.indexOf(",");
  if (idx === -1) return 0;
  const b64 = dataUrl.slice(idx + 1);
  return Math.floor((b64.length * 3) / 4);
}

/**
 * Compresses an uploaded image file via HTML5 canvas to keep the payload under 2.5 MB.
 */
export async function compressImageFile(
  file: File,
): Promise<CompressedImageResult> {
  const imageUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode selected image"));
      el.src = imageUrl;
    });

    let targetWidth = img.naturalWidth || img.width;
    let targetHeight = img.naturalHeight || img.height;

    if (targetWidth > MAX_DIMENSION || targetHeight > MAX_DIMENSION) {
      const scale = Math.min(
        MAX_DIMENSION / targetWidth,
        MAX_DIMENSION / targetHeight,
      );
      targetWidth = Math.max(1, Math.round(targetWidth * scale));
      targetHeight = Math.max(1, Math.round(targetHeight * scale));
    }

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Canvas 2D context unavailable");
    }

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let quality = 0.85;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    let sizeBytes = estimateBase64Bytes(dataUrl);

    while (sizeBytes > MAX_TARGET_BYTES && quality > 0.35) {
      quality -= 0.12;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
      sizeBytes = estimateBase64Bytes(dataUrl);
    }

    if (sizeBytes > MAX_TARGET_BYTES) {
      throw new Error("Compressed image still exceeds 2.5 MB limit");
    }

    return {
      dataUrl,
      sizeBytes,
      width: targetWidth,
      height: targetHeight,
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
