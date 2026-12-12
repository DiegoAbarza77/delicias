// Identificador UUID v4 para el navegador.
// `crypto.randomUUID()` solo existe en contextos seguros (https o localhost). Al abrir la app por http://IP-del-PC
// (por ejemplo desde el celular, en desarrollo) no existe y la página se rompe. `getRandomValues` sí está disponible
// en ambos casos y sigue siendo criptográficamente aleatorio.
type CryptoLike = { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array };

export function makeUid(c: CryptoLike | undefined = globalThis.crypto): string {
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256); // último recurso (navegadores muy antiguos)
  b[6] = (b[6] & 0x0f) | 0x40; // versión 4
  b[8] = (b[8] & 0x3f) | 0x80; // variante RFC 4122
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
