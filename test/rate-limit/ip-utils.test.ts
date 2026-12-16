import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeIp } from "../../src/app/lib/rate-limit/ip-utils";

describe("normalizeIp", () => {
  it("devolve 'unknown' para vazio ou inválido", () => {
    for (const value of [undefined, null, "", "  ", "abc", "1.2.3", "::1::2"]) {
      assert.equal(normalizeIp(value), "unknown", String(value));
    }
  });

  it("mantém IPv4 e remove espaços", () => {
    assert.equal(normalizeIp("203.0.113.7"), "203.0.113.7");
    assert.equal(normalizeIp("  203.0.113.7 "), "203.0.113.7");
  });

  it("extrai o IPv4 de endereços IPv4 mapeados em IPv6", () => {
    assert.equal(normalizeIp("::ffff:203.0.113.7"), "203.0.113.7");
  });

  it("agrupa IPv6 pelo prefixo /64 (4 primeiros grupos)", () => {
    assert.equal(
      normalizeIp("2001:db8:aaaa:bbbb:1:2:3:4"),
      "2001:db8:aaaa:bbbb",
    );
    assert.equal(
      normalizeIp("2001:db8:aaaa:bbbb:ffff:ffff:ffff:ffff"),
      "2001:db8:aaaa:bbbb",
    );
  });

  it("expande '::' e ignora maiúsculas e zeros à esquerda", () => {
    assert.equal(normalizeIp("2001:DB8::1"), "2001:db8:0:0");
    assert.equal(normalizeIp("::1"), "0:0:0:0");
    assert.equal(normalizeIp("2001:0db8:0000:0000::1"), "2001:db8:0:0");
  });

  it("ignora o identificador de zona (%eth0)", () => {
    assert.equal(normalizeIp("fe80::1%eth0"), "fe80:0:0:0");
  });
});
