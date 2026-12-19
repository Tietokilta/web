// Keep the pixel budget of a 3000 × 2250 photo without shortening long receipts unnecessarily.
const MAX_PIXELS = 3000 * 2250;

export async function compressReceipt(file: File, bitmap: ImageBitmap) {
  if (
    file.size <= 1024 * 1024 ||
    file.type !== "image/jpeg" ||
    !/\.jpe?g$/i.test(file.name)
  )
    return file;

  const scale = Math.min(
    1,
    Math.sqrt(MAX_PIXELS / (bitmap.width * bitmap.height)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.floor(bitmap.width * scale);
  canvas.height = Math.floor(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return file;

  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.85),
  );
  if (!blob || blob.type !== "image/jpeg" || blob.size >= file.size)
    return file;

  return new File([blob], file.name, {
    type: blob.type,
    lastModified: file.lastModified,
  });
}
