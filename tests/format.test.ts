import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fromLocalInput, money, toLocalInput, waLink } from "../src/lib/format.ts";

describe("money (CLP)", () => {
  it("formato chileno con punto de miles y sin decimales", () => {
    assert.match(money(38000), /38\.000$/);
    assert.match(money(1234567), /1\.234\.567$/);
    assert.ok(!money(38000).includes(","));
  });
  it("cero y negativos", () => {
    assert.match(money(0), /0$/);
    assert.match(money(-1500), /1\.500$/);
  });
});

describe("waLink (WhatsApp)", () => {
  it("deja solo dígitos en el número", () => {
    assert.ok(waLink("+56 9 1234-5678", "hola")!.startsWith("https://wa.me/56912345678?text="));
  });
  it("codifica el mensaje (saltos de línea, &, emoji)", () => {
    const url = waLink("+56912345678", "Total: $5.000 & saldo\nGracias 🎂")!;
    const text = new URL(url).searchParams.get("text");
    assert.equal(text, "Total: $5.000 & saldo\nGracias 🎂");
  });
  it("un mensaje malicioso no puede inyectar parámetros ni cambiar el destino", () => {
    const url = waLink("+56912345678", "x&phone=999&text=otro#frag")!;
    const u = new URL(url);
    assert.equal(u.hostname, "wa.me");
    assert.equal(u.pathname, "/56912345678");
    assert.equal(u.searchParams.get("phone"), null);
    assert.equal(u.searchParams.get("text"), "x&phone=999&text=otro#frag");
  });
  it("un teléfono con texto no puede cambiar el dominio", () => {
    const url = waLink("evil.com/+56912345678", "hola");
    assert.ok(url === null || new URL(url).hostname === "wa.me");
  });
  it("teléfono demasiado corto, largo o sin dígitos → null", () => {
    assert.equal(waLink("123", "x"), null);
    assert.equal(waLink("1".repeat(16), "x"), null);
    assert.equal(waLink("abc", "x"), null);
  });
});

describe("fechas locales", () => {
  it("toLocalInput ↔ fromLocalInput conserva el instante", () => {
    const iso = new Date(2026, 11, 11, 15, 30).toISOString();
    assert.equal(fromLocalInput(toLocalInput(iso)), iso);
  });
  it("toLocalInput usa el formato de datetime-local", () => {
    assert.match(toLocalInput(new Date(2026, 0, 5, 9, 7).toISOString()), /^2026-01-05T09:07$/);
  });
});
