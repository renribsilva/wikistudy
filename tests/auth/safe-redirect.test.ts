import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  DEFAULT_LOGIN_REDIRECT,
  getSafeCallbackUrl,
} from "../../src/app/lib/auth/safe-redirect";

describe("getSafeCallbackUrl", () => {
  it("aceita caminhos internos de /dashboard, com query", () => {
    assert.equal(getSafeCallbackUrl("/dashboard"), "/dashboard");
    assert.equal(
      getSafeCallbackUrl("/dashboard/settings/account"),
      "/dashboard/settings/account",
    );
    assert.equal(
      getSafeCallbackUrl("/dashboard/settings?tab=1"),
      "/dashboard/settings?tab=1",
    );
  });

  it("ignora espaços nas pontas", () => {
    assert.equal(getSafeCallbackUrl("  /dashboard  "), "/dashboard");
  });

  it("rejeita valores que não são texto ou estão vazios", () => {
    for (const value of [undefined, null, 42, {}, [], "", "   "]) {
      assert.equal(getSafeCallbackUrl(value), DEFAULT_LOGIN_REDIRECT);
    }
  });

  it("rejeita outros sites e URLs absolutas", () => {
    for (const value of [
      "https://evil.com",
      "http://evil.com/dashboard",
      "//evil.com",
      "//evil.com/dashboard",
      "javascript:alert(1)",
      "dashboard",
    ]) {
      assert.equal(getSafeCallbackUrl(value), DEFAULT_LOGIN_REDIRECT, value);
    }
  });

  it("rejeita barra invertida e caracteres de controle", () => {
    for (const value of [
      "/\\evil.com",
      "/dashboard\\..\\x",
      "/dashboard\nSet-Cookie: a=b",
      "/dashboard\r\n",
      "/dashboard\u0000",
      "/dashboard\u007f",
    ]) {
      assert.equal(getSafeCallbackUrl(value), DEFAULT_LOGIN_REDIRECT);
    }
  });

  it("rejeita rotas fora de /dashboard", () => {
    for (const value of [
      "/",
      "/login",
      "/api/auth/google",
      "/dashboardx",
      "/dashboard-evil",
    ]) {
      assert.equal(getSafeCallbackUrl(value), DEFAULT_LOGIN_REDIRECT, value);
    }
  });

  it("rejeita valores com mais de 300 caracteres", () => {
    assert.equal(
      getSafeCallbackUrl(`/dashboard/${"a".repeat(300)}`),
      DEFAULT_LOGIN_REDIRECT,
    );
  });

  it("normaliza segmentos com ponto antes de checar a rota", () => {
    assert.equal(getSafeCallbackUrl("/dashboard/../login"), DEFAULT_LOGIN_REDIRECT);
  });
});
