import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeUid } from "../src/lib/uid.ts";

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe("makeUid (UUID en contextos sin crypto.randomUUID)", () => {
  it("usa randomUUID cuando existe", () => {
    assert.equal(makeUid({ randomUUID: () => "fijo" }), "fijo");
  });
  it("sin randomUUID (http://IP en el celular) genera un UUID v4 válido con getRandomValues", () => {
    const c = { getRandomValues: (a: Uint8Array) => globalThis.crypto.getRandomValues(a) };
    for (let i = 0; i < 50; i++) assert.match(makeUid(c), V4);
  });
  it("sin ningún crypto sigue generando un UUID v4 válido", () => {
    assert.match(makeUid({}), V4);
  });
  it("los identificadores no se repiten", () => {
    const c = { getRandomValues: (a: Uint8Array) => globalThis.crypto.getRandomValues(a) };
    assert.equal(new Set(Array.from({ length: 500 }, () => makeUid(c))).size, 500);
  });
});
