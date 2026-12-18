import { performance } from "node:perf_hooks";
import {
  CLOCK_READ_OPERATION_TIMEOUT_MS,
  CREATION_LOCK_GRACE_MARGIN_MS,
  CREATION_LOCK_RENEW_INTERVAL_MS,
  CREATION_LOCK_TTL_MS,
} from "../times";
import {
  DistributedLockLostError,
  LeaseGuard,
  StartLockRenewalLoopOptions,
} from "./classes-types";
import {
  createLeaseWatchdog,
  hasPendingLockRenewals,
  renewDistributedCreationLock,
  verifyLeaseOwnershipInDb,
  waitForPendingLockRenewals,
} from "./helpers/lease-helpers";
import { awaitWithAbortSignal } from "./helpers/await-with-abort-signal";

export function startLockRenewalLoop(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
  options: StartLockRenewalLoopOptions,
): {
  lease: LeaseGuard;
  stop: (options?: { waitForInFlightMs?: number }) => Promise<void>;
  ready: Promise<void>;
} {
  const ttlMs = options?.ttlMs ?? CREATION_LOCK_TTL_MS;
  const clock = options?.clock;
  const initialExpiresAtMs = options?.initialExpiresAtMs;

  const controller = new AbortController();

  let initialized = false;
  let lost = false;
  let renewing = false;
  let stopped = false;
  let activeRenewalPromise: Promise<void> | null = null;
  let timer: ReturnType<typeof setInterval> | null = null;

  let leaseExpiresAtMs =
    typeof initialExpiresAtMs === "number" &&
    Number.isFinite(initialExpiresAtMs)
      ? initialExpiresAtMs
      : 0;

  // Referência monotônica sincronizada com o relógio do PostgreSQL
  let syncedDbNowMs = 0;
  let localMidpointPerfMs = performance.now();

  const syncDbClockReference = (
    dbNowMs: number,
    beforePerfMs: number,
    afterPerfMs: number,
  ) => {
    syncedDbNowMs = dbNowMs;
    localMidpointPerfMs = (beforePerfMs + afterPerfMs) / 2;
  };

  const readDbNowAndSync = async (): Promise<number> => {
    if (controller.signal.aborted) {
      throw new DistributedLockLostError();
    }

    const timeoutSignal = AbortSignal.timeout(CLOCK_READ_OPERATION_TIMEOUT_MS);

    const combinedSignal = AbortSignal.any([controller.signal, timeoutSignal]);

    const beforePerfMs = performance.now();

    try {
      const dbNowMs = await awaitWithAbortSignal(clock.nowMs(), combinedSignal);

      if (controller.signal.aborted) {
        throw new DistributedLockLostError();
      }

      const afterPerfMs = performance.now();

      syncDbClockReference(dbNowMs, beforePerfMs, afterPerfMs);

      return dbNowMs;
    } catch (err) {
      if (controller.signal.aborted) {
        throw new DistributedLockLostError();
      }

      if (timeoutSignal.aborted) {
        throw new Error(
          `Timeout ao consultar o relógio PostgreSQL (${CLOCK_READ_OPERATION_TIMEOUT_MS} ms).`,
        );
      }

      throw err;
    }
  };

  const getEstimatedDbNowMs = () =>
    syncedDbNowMs + (performance.now() - localMidpointPerfMs);

  const isInactive = () => stopped || lost;

  const abortInvalidInitialization = (reason: string): Promise<never> => {
    initialized = false;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    markLost();
    return Promise.reject(new Error(reason));
  };

  const markLost = () => {
    if (lost) {
      return;
    }
    lost = true;
    initialized = false;
    renewing = false;
    if (timer !== null) {
      clearInterval(timer);
      timer = null;
    }
    watchdog.stop();
    controller.abort(new DistributedLockLostError());
  };

  const watchdog = createLeaseWatchdog({
    getLeaseExpiresAtMs: () => leaseExpiresAtMs,
    getEstimatedDbNowMs,
    isRenewing: () => renewing,
    isInactive,
    onExpire: markLost,
  });

  timer = setInterval(() => {
    if (
      !initialized ||
      isInactive() ||
      renewing ||
      hasPendingLockRenewals(userId, ownerToken, fencingToken)
    ) {
      return;
    }

    renewing = true;
    // Inicia imediatamente a contagem do timeout de confirmação (duração local)
    watchdog.onRenewalStart();

    const runPromise = (async () => {
      try {
        await readDbNowAndSync();
        if (isInactive()) {
          return;
        }

        const result = await renewDistributedCreationLock(
          userId,
          ownerToken,
          fencingToken,
          ttlMs,
          controller.signal,
        );

        if (isInactive()) {
          return;
        }

        if (result.ok === true) {
          leaseExpiresAtMs = result.nextExpiresAtMs;
          return;
        }

        if (result.ok === false) {
          if (result.reason === "lost") {
            markLost();
            return;
          }

          const nowAfterFailMs = await readDbNowAndSync();
          if (isInactive()) {
            return;
          }

          if (
            leaseExpiresAtMs - nowAfterFailMs <=
            CREATION_LOCK_GRACE_MARGIN_MS
          ) {
            markLost();
          }
        }
      } catch {
        if (!isInactive()) {
          markLost();
        }
      } finally {
        renewing = false;
        watchdog.onRenewalEnd();
      }
    })();

    const trackedPromise = runPromise.finally(() => {
      if (activeRenewalPromise === trackedPromise) {
        activeRenewalPromise = null;
      }
    });

    activeRenewalPromise = trackedPromise;

    void activeRenewalPromise;
  }, CREATION_LOCK_RENEW_INTERVAL_MS);

  timer.unref?.();

  const hasValidClock =
    clock !== undefined && typeof clock.nowMs === "function";
  const hasValidInitialExpiresAt =
    typeof initialExpiresAtMs === "number" &&
    Number.isFinite(initialExpiresAtMs);

  let ready: Promise<void>;

  if (!hasValidClock || !hasValidInitialExpiresAt) {
    ready = abortInvalidInitialization(
      "As opções clock e initialExpiresAtMs (número finito) são obrigatórias para iniciar o lease.",
    );
  } else {
    ready = (async () => {
      try {
        await readDbNowAndSync();
        if (isInactive()) {
          throw new DistributedLockLostError();
        }
        leaseExpiresAtMs = initialExpiresAtMs;
        initialized = true;
      } catch (err) {
        if (!isInactive()) {
          markLost();
        }
        throw err;
      }
    })();
  }

  const assertNotClosedOrLost = () => {
    if (lost || stopped) {
      throw new DistributedLockLostError();
    }
  };

  return {
    lease: {
      fencingToken,
      signal: controller.signal,
      isValid: () => !lost && !stopped,
      throwIfLostLocally: () => {
        assertNotClosedOrLost();
      },
      assertActiveInDb: async () => {
        assertNotClosedOrLost();
        const active = await verifyLeaseOwnershipInDb(
          userId,
          ownerToken,
          fencingToken,
        );
        assertNotClosedOrLost();
        if (!active) {
          markLost();
          throw new DistributedLockLostError();
        }
      },
    },
    stop: async (stopOptions) => {
      if (!stopped) {
        stopped = true;
        initialized = false;
        watchdog.stop();
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        if (!controller.signal.aborted) {
          controller.abort();
        }
      }

      const pendingDrain = Promise.allSettled([
        activeRenewalPromise ?? Promise.resolve(),
        waitForPendingLockRenewals(userId, ownerToken, fencingToken),
      ]).then(() => undefined);

      const waitMs = stopOptions?.waitForInFlightMs ?? Number.POSITIVE_INFINITY;
      if (!Number.isFinite(waitMs)) {
        await pendingDrain;
        return;
      }

      const deadlinePerfMs = performance.now() + Math.max(0, waitMs);
      const remainingMs = Math.max(0, deadlinePerfMs - performance.now());

      let timeoutId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, remainingMs);
      });

      await Promise.race([pendingDrain, timeoutPromise]).finally(() => {
        if (timeoutId !== undefined) {
          clearTimeout(timeoutId);
        }
      });
    },
    ready,
  };
}
