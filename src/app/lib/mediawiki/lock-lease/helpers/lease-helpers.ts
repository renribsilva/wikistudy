import { and, eq, sql } from "drizzle-orm";
import {
  DistributedLockLostError,
  LeaseWatchdog,
  LeaseWatchdogOptions,
  RenewLockResult,
} from "../classes-types";
import {
  CREATION_LOCK_GRACE_MARGIN_MS,
  CREATION_LOCK_TTL_MS,
  LEASE_VERIFY_OPERATION_TIMEOUT_MS,
  LEASE_VERIFY_STATEMENT_TIMEOUT_MS,
  RENEWAL_CONFIRMATION_TIMEOUT_MS,
  RENEWAL_OPERATION_TIMEOUT_MS,
  RENEWAL_STATEMENT_TIMEOUT_MS,
  WATCHDOG_CHECK_INTERVAL_MS,
} from "../../times";
import { db } from "@/app/lib/database/db";
import { mediawikiAccountCreationLocks } from "@/app/lib/database/schema";

const pendingRenewalTransactions = new Map<string, Set<Promise<unknown>>>();

function getLeaseTxKey(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): string {
  return `${userId}:${ownerToken}:${fencingToken.toString()}`;
}

function trackRenewalTx<T>(key: string, txPromise: Promise<T>): Promise<T> {
  let set = pendingRenewalTransactions.get(key);
  if (!set) {
    set = new Set();
    pendingRenewalTransactions.set(key, set);
  }
  const tracked = txPromise.finally(() => {
    const currentSet = pendingRenewalTransactions.get(key);
    if (currentSet) {
      currentSet.delete(tracked);
      if (currentSet.size === 0) {
        pendingRenewalTransactions.delete(key);
      }
    }
  });
  set.add(tracked);
  return tracked;
}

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

export function awaitWithAbortSignal<T>(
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

function isTimeoutLikeError(err: unknown): boolean {
  if (!(err instanceof Error)) {
    return false;
  }
  const code = (err as { code?: unknown }).code;
  return (
    err.name === "TimeoutError" ||
    err.name === "AbortError" ||
    code === "57014" ||
    code === "ER_STATEMENT_TIMEOUT" ||
    code === "PROTOCOL_SEQUENCE_TIMEOUT"
  );
}

export async function waitForPendingLockRenewals(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): Promise<void> {
  const key = getLeaseTxKey(userId, ownerToken, fencingToken);

  while (true) {
    const set = pendingRenewalTransactions.get(key);
    if (!set || set.size === 0) {
      return;
    }
    await Promise.allSettled(Array.from(set));
  }
}

export function createLeaseWatchdog({
  getLeaseExpiresAtMs,
  getEstimatedDbNowMs,
  isRenewing,
  isInactive,
  onExpire,
}: LeaseWatchdogOptions): LeaseWatchdog {
  let renewalStartedPerfMs: number | null = null;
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
    renewalStartedPerfMs = null;
    clearRenewalTimeout();
    clearInterval(watchdogTimer);
    onExpire();
  };

  const evaluate = () => {
    if (expired || isInactive()) {
      return;
    }

    const nowPerfMs = performance.now();
    const renewalTimedOut =
      isRenewing() &&
      renewalStartedPerfMs !== null &&
      nowPerfMs - renewalStartedPerfMs >= RENEWAL_CONFIRMATION_TIMEOUT_MS;

    const dbNowMs = getEstimatedDbNowMs ? getEstimatedDbNowMs() : Date.now();
    const pastGraceMargin =
      getLeaseExpiresAtMs() - dbNowMs <= CREATION_LOCK_GRACE_MARGIN_MS;

    if (renewalTimedOut || pastGraceMargin) {
      triggerExpire();
    }
  };

  const watchdogTimer = setInterval(evaluate, WATCHDOG_CHECK_INTERVAL_MS);
  watchdogTimer.unref?.();

  return {
    onRenewalStart: () => {
      if (expired || isInactive()) {
        return;
      }
      renewalStartedPerfMs = performance.now();
      clearRenewalTimeout();

      renewalTimeoutId = setTimeout(() => {
        if (!expired && !isInactive() && isRenewing()) {
          triggerExpire();
        }
      }, RENEWAL_CONFIRMATION_TIMEOUT_MS);
      renewalTimeoutId.unref?.();
    },
    onRenewalEnd: () => {
      renewalStartedPerfMs = null;
      clearRenewalTimeout();
    },
    stop: () => {
      expired = true;
      renewalStartedPerfMs = null;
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

  const txKey = getLeaseTxKey(userId, ownerToken, fencingToken);

  try {
    if (combinedSignal.aborted) {
      return {
        ok: false,
        reason: signal?.aborted ? "lost" : "transient_error",
      };
    }

    const statementTimeoutMs = Math.max(
      1,
      Math.round(RENEWAL_STATEMENT_TIMEOUT_MS),
    );

    const rawTxPromise = db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT set_config('statement_timeout', ${String(statementTimeoutMs)}, true)`,
      );

      if (combinedSignal.aborted) {
        return null;
      }

      const updatedRows = await tx
        .update(mediawikiAccountCreationLocks)
        .set({
          expiresAt: sql`clock_timestamp() + (${ttlMs} * interval '1 millisecond')`,
        })
        .where(
          and(
            eq(mediawikiAccountCreationLocks.userId, userId),
            eq(mediawikiAccountCreationLocks.ownerToken, ownerToken),
            eq(mediawikiAccountCreationLocks.fencingToken, fencingToken),
            sql`${mediawikiAccountCreationLocks.expiresAt} > clock_timestamp()`,
          ),
        )
        .returning({
          expiresAtMs: sql<
            number | string | bigint
          >`(EXTRACT(EPOCH FROM ${mediawikiAccountCreationLocks.expiresAt}) * 1000)::bigint`,
        });

      return updatedRows[0] ?? null;
    });

    const txPromise = trackRenewalTx(txKey, rawTxPromise);
    txPromise.catch(() => {});

    const renewedRow = await awaitWithAbortSignal(txPromise, combinedSignal);
    if (signal?.aborted) {
      return { ok: false, reason: "lost" };
    }

    if (renewalTimeoutSignal.aborted) {
      return { ok: false, reason: "transient_error" };
    }

    if (!renewedRow) {
      console.warn(
        "[MediaWiki] Renovação de lock falhou; lease expirado, inexistente ou superado:",
        { userId, fencingToken: fencingToken.toString() },
      );
      return { ok: false, reason: "lost" };
    }

    const dbExpiresAtMs = Number(renewedRow.expiresAtMs);
    if (!Number.isFinite(dbExpiresAtMs) || dbExpiresAtMs <= 0) {
      console.warn(
        "[MediaWiki] Expiração inválida retornada pelo PostgreSQL na renovação:",
        {
          userId,
          fencingToken: fencingToken.toString(),
          raw: renewedRow.expiresAtMs,
        },
      );
      return { ok: false, reason: "transient_error" };
    }

    return {
      ok: true,
      nextExpiresAtMs: dbExpiresAtMs,
    };
  } catch (err) {
    if (signal?.aborted) {
      return { ok: false, reason: "lost" };
    }

    if (renewalTimeoutSignal.aborted || isTimeoutLikeError(err)) {
      console.warn(
        "[MediaWiki] Timeout na operação ou instrução de renovação do lock:",
        {
          userId,
          fencingToken: fencingToken.toString(),
          operationTimeoutMs: RENEWAL_OPERATION_TIMEOUT_MS,
          statementTimeoutMs: RENEWAL_STATEMENT_TIMEOUT_MS,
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
  const timeoutSignal = AbortSignal.timeout(LEASE_VERIFY_OPERATION_TIMEOUT_MS);

  const statementTimeoutMs = Math.max(
    1,
    Math.round(LEASE_VERIFY_STATEMENT_TIMEOUT_MS),
  );

  const txPromise = db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config('statement_timeout', ${String(statementTimeoutMs)}, true)`,
    );

    const rows = await tx
      .select({
        ownerToken: mediawikiAccountCreationLocks.ownerToken,
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
      })
      .from(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          sql`${mediawikiAccountCreationLocks.expiresAt} > clock_timestamp()`,
        ),
      )
      .limit(1);

    return rows[0] ?? null;
  });

  const current = await awaitWithAbortSignal(txPromise, timeoutSignal);

  if (!current) {
    return false;
  }

  return (
    current.ownerToken === ownerToken &&
    BigInt(current.fencingToken) === fencingToken
  );
}

export function hasPendingLockRenewals(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): boolean {
  const key = getLeaseTxKey(userId, ownerToken, fencingToken);
  const set = pendingRenewalTransactions.get(key);
  return Boolean(set && set.size > 0);
}
