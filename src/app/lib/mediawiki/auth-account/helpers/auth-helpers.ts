// Comunicação HTTP, cookies e interpretação de respostas.
import "server-only";
import { MW_REQUEST_TIMEOUT_MS } from "../../times";
import { DistributedLockLostError } from "../../lock-lease/classes-types";

const LEASE_ABORT_ERROR_MESSAGE =
  "Operação cancelada porque o bloqueio de criação foi perdido ou expirado.";

export function createCombinedSignal(
  timeoutMs: number,
  externalSignal?: AbortSignal,
): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);

  if (!externalSignal) {
    return timeoutSignal;
  }

  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeoutSignal, externalSignal]);
  }

  const controller = new AbortController();

  const cleanup = () => {
    timeoutSignal.removeEventListener("abort", handleTimeoutAbort);
    externalSignal.removeEventListener("abort", handleExternalAbort);
  };

  const handleTimeoutAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(timeoutSignal.reason);
    }
    cleanup();
  };

  const handleExternalAbort = () => {
    if (!controller.signal.aborted) {
      controller.abort(
        externalSignal.reason ?? new Error(LEASE_ABORT_ERROR_MESSAGE),
      );
    }
    cleanup();
  };

  if (timeoutSignal.aborted) {
    handleTimeoutAbort();
    return controller.signal;
  }

  if (externalSignal.aborted) {
    handleExternalAbort();
    return controller.signal;
  }

  timeoutSignal.addEventListener("abort", handleTimeoutAbort, {
    once: true,
  });

  externalSignal.addEventListener("abort", handleExternalAbort, {
    once: true,
  });

  return controller.signal;
}

export function createRequestSignal(leaseSignal: AbortSignal): AbortSignal {
  const timeoutSignal = AbortSignal.timeout(MW_REQUEST_TIMEOUT_MS);
  if (typeof AbortSignal.any === "function") {
    return AbortSignal.any([timeoutSignal, leaseSignal]);
  }

  const controller = new AbortController();

  const onAbort = (sourceSignal: AbortSignal) => {
    if (!controller.signal.aborted) {
      controller.abort(sourceSignal.reason ?? new DistributedLockLostError());
    }
    timeoutSignal.removeEventListener("abort", handleTimeoutAbort);
    leaseSignal.removeEventListener("abort", handleLeaseAbort);
  };

  const handleTimeoutAbort = () => onAbort(timeoutSignal);
  const handleLeaseAbort = () => onAbort(leaseSignal);

  if (timeoutSignal.aborted) {
    handleTimeoutAbort();
    return controller.signal;
  }

  if (leaseSignal.aborted) {
    handleLeaseAbort();
    return controller.signal;
  }

  timeoutSignal.addEventListener("abort", handleTimeoutAbort, { once: true });
  leaseSignal.addEventListener("abort", handleLeaseAbort, { once: true });

  return controller.signal;
}
