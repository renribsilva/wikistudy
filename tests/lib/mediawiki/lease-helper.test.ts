import { awaitWithAbortSignal } from "@/app/lib/mediawiki/lock-lease/helpers/await-with-abort-signal";
import assert from "node:assert/strict";
import { describe, it } from "node:test";

describe("awaitWithAbortSignal", () => {
  it("resolve quando a Promise termina antes do abort", async () => {
    const controller = new AbortController();

    const result = await awaitWithAbortSignal(
      Promise.resolve("success"),
      controller.signal,
    );

    assert.equal(result, "success");
  });

  it("propaga a rejeição original da Promise", async () => {
    const controller = new AbortController();
    const error = new Error("Falha na operação");

    await assert.rejects(
      awaitWithAbortSignal(Promise.reject(error), controller.signal),
      (err) => err === error,
    );
  });

  it("rejeita quando o sinal aborta durante a operação", async () => {
    const controller = new AbortController();

    const promise = new Promise<string>(() => {});

    const result = awaitWithAbortSignal(promise, controller.signal);

    const reason = new Error("Operação cancelada");
    controller.abort(reason);

    await assert.rejects(result, (err) => err === reason);
  });

  it("observa a Promise original mesmo quando o sinal já está abortado", async () => {
    const controller = new AbortController();
    const reason = new Error("Abortado previamente");

    controller.abort(reason);

    let rejectOriginal!: (error: Error) => void;

    const originalPromise = new Promise<string>((_, reject) => {
      rejectOriginal = reject;
    });

    await assert.rejects(
      awaitWithAbortSignal(originalPromise, controller.signal),
      (err) => err === reason,
    );

    // A rejeição posterior não deve gerar unhandled rejection.
    rejectOriginal(new Error("Falha tardia"));
  });
});
