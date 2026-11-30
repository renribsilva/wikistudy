import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "../../database/db";
import {
  CREATION_LOCK_GRACE_MARGIN_MS,
  CREATION_LOCK_TTL_MS,
  RENEWAL_CONFIRMATION_TIMEOUT_MS,
  RENEWAL_OPERATION_TIMEOUT_MS,
  RENEWAL_STATEMENT_TIMEOUT_MS,
  WATCHDOG_CHECK_INTERVAL_MS,
} from "../times";
import {
  DistributedLockLostError,
  LeaseWatchdog,
  LeaseWatchdogOptions,
  RenewLockResult,
} from "./classes-types";
import { mediawikiAccountCreationLocks } from "../../database/schema";

function combineAbortSignals(signals: Array<AbortSignal | undefined>): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const activeSignals = signals.filter(
    (s): s is AbortSignal => s !== undefined,
  );

  if (activeSignals.length === 0) {
    const controller = new AbortController();
    return { signal: controller.signal, cleanup: () => {} };
  }

  if (typeof AbortSignal.any === "function") {
    return {
      signal: AbortSignal.any(activeSignals),
      cleanup: () => {},
    };
  }

  const controller = new AbortController();
  const listeners: Array<{ target: AbortSignal; handler: () => void }> = [];

  const onAbort = (source: AbortSignal) => {
    if (!controller.signal.aborted) {
      controller.abort(source.reason ?? new DistributedLockLostError());
    }
    for (const { target, handler } of listeners) {
      target.removeEventListener("abort", handler);
    }
  };

  for (const s of activeSignals) {
    if (s.aborted) {
      onAbort(s);
      return { signal: controller.signal, cleanup: () => {} };
    }
    const handler = () => onAbort(s);
    listeners.push({ target: s, handler });
    s.addEventListener("abort", handler, { once: true });
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      for (const { target, handler } of listeners) {
        target.removeEventListener("abort", handler);
      }
    },
  };
}

function awaitWithAbortSignal<T>(
  promise: Promise<T>,
  abortSignal: AbortSignal,
): Promise<T> {
  if (abortSignal.aborted) {
    return Promise.reject(
      abortSignal.reason ??
        new DOMException("Operação abortada.", "AbortError"),
    );
  }

  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(
        abortSignal.reason ??
          new DOMException("Operação abortada.", "AbortError"),
      );
    };

    abortSignal.addEventListener("abort", onAbort, { once: true });

    promise.then(
      (value) => {
        abortSignal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (err) => {
        abortSignal.removeEventListener("abort", onAbort);
        reject(err);
      },
    );
  });
}

export function createLeaseWatchdog({
  getLeaseExpiresAtMs,
  isRenewing,
  isInactive,
  onExpire,
}: LeaseWatchdogOptions): LeaseWatchdog {
  let renewalStartedAtMs: number | null = null;
  let renewalTimeoutId: ReturnType<typeof setTimeout> | null = null;
  let expired = false;

  const clearRenewalTimeout = () => {
    if (renewalTimeoutId !== null) {
      clearTimeout(renewalTimeoutId);
      renewalTimeoutId = null;
    }
  };

  const triggerExpire = () => {
    if (expired || isInactive()) {
      return;
    }
    expired = true;
    renewalStartedAtMs = null;
    clearRenewalTimeout();
    clearInterval(watchdogTimer);
    onExpire();
  };

  const evaluate = () => {
    if (expired || isInactive()) {
      return;
    }

    const now = Date.now();
    const renewalTimedOut =
      isRenewing() &&
      renewalStartedAtMs !== null &&
      now - renewalStartedAtMs >= RENEWAL_CONFIRMATION_TIMEOUT_MS;

    const pastGraceMargin =
      getLeaseExpiresAtMs() - now <= CREATION_LOCK_GRACE_MARGIN_MS;

    if (renewalTimedOut || pastGraceMargin) {
      triggerExpire();
    }
  };

  const watchdogTimer = setInterval(evaluate, WATCHDOG_CHECK_INTERVAL_MS);
  watchdogTimer.unref?.();

  return {
    onRenewalStart: (startedAtMs = Date.now()) => {
      if (expired || isInactive()) {
        return;
      }
      renewalStartedAtMs = startedAtMs;
      clearRenewalTimeout();

      // Watchdog independente da Promise: se não confirmar dentro do prazo, dispara onExpire.
      renewalTimeoutId = setTimeout(() => {
        if (!expired && !isInactive() && isRenewing()) {
          triggerExpire();
        }
      }, RENEWAL_CONFIRMATION_TIMEOUT_MS);
      renewalTimeoutId.unref?.();
    },
    onRenewalEnd: () => {
      renewalStartedAtMs = null;
      clearRenewalTimeout();
    },
    stop: () => {
      expired = true;
      renewalStartedAtMs = null;
      clearRenewalTimeout();
      clearInterval(watchdogTimer);
    },
  };
}

export async function renewDistributedCreationLock(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
  ttlMs = CREATION_LOCK_TTL_MS,
  signal?: AbortSignal,
): Promise<RenewLockResult> {
  if (signal?.aborted) {
    return { ok: false, reason: "lost" };
  }

  const renewalTimeoutSignal = AbortSignal.timeout(
    RENEWAL_OPERATION_TIMEOUT_MS,
  );
  const { signal: combinedSignal, cleanup } = combineAbortSignals([
    signal,
    renewalTimeoutSignal,
  ]);

  try {
    if (combinedSignal.aborted) {
      return {
        ok: false,
        reason: signal?.aborted ? "lost" : "transient_error",
      };
    }

    const txPromise = db.transaction(async (tx) => {
      // Limita o tempo da query no PostgreSQL para evitar renovação pendurada além do watchdog.
      await tx.execute(
        sql`SELECT set_config('statement_timeout', ${String(RENEWAL_STATEMENT_TIMEOUT_MS)}, true)`,
      );

      if (combinedSignal.aborted) {
        return [];
      }

      return tx
        .update(mediawikiAccountCreationLocks)
        .set({
          expiresAt: sql`now() + (${ttlMs} * interval '1 millisecond')`,
        })
        .where(
          and(
            eq(mediawikiAccountCreationLocks.userId, userId),
            eq(mediawikiAccountCreationLocks.ownerToken, ownerToken),
            eq(mediawikiAccountCreationLocks.fencingToken, fencingToken),
            gt(mediawikiAccountCreationLocks.expiresAt, sql`now()`),
          ),
        )
        .returning({
          expiresAt: mediawikiAccountCreationLocks.expiresAt,
        });
    });

    // Evita unhandled rejection caso txPromise rejeite após o combinedSignal encerrar a espera.
    txPromise.catch(() => {});

    const updated = await awaitWithAbortSignal(txPromise, combinedSignal);

    if (signal?.aborted) {
      return { ok: false, reason: "lost" };
    }

    if (renewalTimeoutSignal.aborted) {
      return { ok: false, reason: "transient_error" };
    }

    const renewedRow = updated[0];
    if (!renewedRow) {
      console.warn(
        "[MediaWiki] Renovação de lock falhou; lease expirado, inexistente ou superado:",
        { userId, fencingToken: fencingToken.toString() },
      );
      return { ok: false, reason: "lost" };
    }

    const dbExpiresAtMs =
      renewedRow.expiresAt instanceof Date
        ? renewedRow.expiresAt.getTime()
        : new Date(renewedRow.expiresAt).getTime();

    return {
      ok: true,
      nextExpiresAtMs: Number.isFinite(dbExpiresAtMs)
        ? dbExpiresAtMs
        : Date.now() + ttlMs,
    };
  } catch (err) {
    if (signal?.aborted) {
      return { ok: false, reason: "lost" };
    }

    if (renewalTimeoutSignal.aborted) {
      console.warn(
        "[MediaWiki] Timeout próprio da operação de renovação atingido:",
        {
          userId,
          fencingToken: fencingToken.toString(),
          timeoutMs: RENEWAL_OPERATION_TIMEOUT_MS,
          err,
        },
      );
      return { ok: false, reason: "transient_error" };
    }

    console.warn("[MediaWiki] Falha transitória ao renovar lock distribuído:", {
      userId,
      fencingToken: fencingToken.toString(),
      err,
    });
    return { ok: false, reason: "transient_error" };
  } finally {
    cleanup();
  }
}

export async function verifyLeaseOwnershipInDb(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): Promise<boolean> {
  const rows = await db
    .select({
      ownerToken: mediawikiAccountCreationLocks.ownerToken,
      fencingToken: mediawikiAccountCreationLocks.fencingToken,
    })
    .from(mediawikiAccountCreationLocks)
    .where(
      and(
        eq(mediawikiAccountCreationLocks.userId, userId),
        sql`${mediawikiAccountCreationLocks.expiresAt} > now()`,
      ),
    )
    .limit(1);

  const current = rows[0];
  if (!current) {
    return false;
  }

  return (
    current.ownerToken === ownerToken &&
    BigInt(current.fencingToken) === fencingToken
  );
}
