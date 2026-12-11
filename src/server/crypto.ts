import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Comparación en tiempo constante (se comparan hashes, así no filtra ni el largo). */
export function safeEqual(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

export const hashSessionId = (sid: string) => sha256(`session:${sid}`);

/** Identificador de sesión: 256 bits aleatorios. En la base solo se guarda su hash. */
export const newSessionId = () => randomBytes(32).toString("base64url");

const mac = (sid: string, secret: string) => createHmac("sha256", secret).update(sid).digest("base64url");

export const signToken = (sid: string, secret: string) => `${sid}.${mac(sid, secret)}`;

/** Devuelve el id de sesión si la firma es válida; null si fue manipulado. */
export function verifyToken(token: string, secret: string): string | null {
  if (typeof token !== "string" || token.length > 200) return null;
  const i = token.lastIndexOf(".");
  if (i <= 0) return null;
  const sid = token.slice(0, i);
  return safeEqual(token.slice(i + 1), mac(sid, secret)) ? sid : null;
}
