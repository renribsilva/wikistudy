import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatRetryAfter } from "../../src/app/lib/rate-limit/format-retry-after";

describe("formatRetryAfter", () => {
  it("usa '1 minuto' até 60 segundos (inclusive zero e negativo)", () => {
    for (const seconds of [-5, 0, 1, 59, 60]) {
      assert.equal(formatRetryAfter(seconds), "1 minuto", String(seconds));
    }
  });

  it("arredonda minutos para cima", () => {
    assert.equal(formatRetryAfter(61), "2 minutos");
    assert.equal(formatRetryAfter(120), "2 minutos");
    assert.equal(formatRetryAfter(121), "3 minutos");
    assert.equal(formatRetryAfter(3599), "60 minutos");
  });

  it("passa para horas a partir de 3600 segundos, com singular e plural", () => {
    assert.equal(formatRetryAfter(3600), "1 hora");
    assert.equal(formatRetryAfter(3601), "2 horas");
    assert.equal(formatRetryAfter(7200), "2 horas");
    assert.equal(formatRetryAfter(86400), "24 horas");
  });
});
