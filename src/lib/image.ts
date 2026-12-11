const MAX_SIDE = 1200;
const MAX_INPUT_BYTES = 15 * 1024 * 1024;
const ALLOWED = ["image/jpeg", "image/png", "image/webp"];

/** Valida y comprime una foto en el navegador → data URL JPEG liviano (máx. ~1200px). */
export async function compressImage(file: File): Promise<string> {
  if (!ALLOWED.includes(file.type)) throw new Error("Solo se aceptan fotos JPG, PNG o WebP");
  if (file.size > MAX_INPUT_BYTES) throw new Error("La foto pesa demasiado (máx. 15 MB)");

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo leer la imagen");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo procesar la imagen");
  ctx.drawImage(bitmap, 0, 0, w, h); // re-dibujar elimina metadatos (EXIF/GPS)
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.72);
}
