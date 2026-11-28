import "server-only";

import crypto from "node:crypto";
import { and, eq, gt, sql } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import {
  mediawikiAccountCreationLocks,
  mediawikiAccountFencingCounters,
} from "@/app/lib/database/schema";
import { MW_REQUEST_TIMEOUT_MS } from "@/app/lib/mediawiki/mw-http";

export const CREATION_LOCK_TTL_MS = 180_000;
export const CREATION_LOCK_RENEW_INTERVAL_MS = 30_000;
export const CREATION_LOCK_GRACE_MARGIN_MS = 45_000;

const RENEWAL_CONFIRMATION_TIMEOUT_MS = Math.min(
  CREATION_LOCK_RENEW_INTERVAL_MS,
  15_000,
);

const WATCHDOG_CHECK_INTERVAL_MS = 5_000;

// Menor que RENEWAL_CONFIRMATION_TIMEOUT_MS para abortar a query no PostgreSQL antes do watchdog estourar.
const RENEWAL_STATEMENT_TIMEOUT_MS = Math.max(
  1_000,
  Math.min(RENEWAL_CONFIRMATION_TIMEOUT_MS - 5_000, 10_000),
);

// Timeout próprio da operação de renovação (inclui espera de conexão + transação), menor que o watchdog.
const RENEWAL_OPERATION_TIMEOUT_MS = Math.max(
  1_000,
  RENEWAL_CONFIRMATION_TIMEOUT_MS - 2_000,
);

export type DbTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type AcquiredLock = {
  acquired: boolean;
  ownerToken: string;
  fencingToken: bigint;
};

export type RenewLockResult =
  | { ok: true; nextExpiresAtMs: number }
  | { ok: false; reason: "lost" | "transient_error" };

export type LeaseGuard = {
  fencingToken: bigint;
  signal: AbortSignal;
  isValid: () => boolean;
  throwIfLostLocally: () => void;
  assertActiveInDb: () => Promise<void>;
};

export async function withAccountLease<T>(
  userId: string,
  fn: (lease: LeaseGuard) => Promise<T>,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<T> {
  const lock = await acquireDistributedCreationLock(userId, ttlMs);
  if (!lock.acquired) {
    throw new LockNotAcquiredError();
  }

  const { lease, stop } = startLockRenewalLoop(
    userId,
    lock.ownerToken,
    lock.fencingToken,
    ttlMs,
  );

  try {
    return await fn(lease);
  } finally {
    stop();
    await releaseDistributedCreationLock(
      userId,
      lock.ownerToken,
      lock.fencingToken,
    );
  }
}

export class DistributedLockLostError extends Error {
  constructor(
    message = "Lock distribuído perdido, expirado ou superado por novo fencing token.",
  ) {
    super(message);
    this.name = "DistributedLockLostError";
  }
}

export class LockNotAcquiredError extends Error {
  constructor(
    message = "Já existe uma criação ou recuperação de conta em andamento para este usuário.",
  ) {
    super(message);
    this.name = "LockNotAcquiredError";
  }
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

export async function allocateNextFencingToken(
  userId: string,
  executor: Pick<typeof db, "insert"> = db,
): Promise<bigint> {
  const now = new Date();
  const rows = await executor
    .insert(mediawikiAccountFencingCounters)
    .values({
      userId,
      lastFencingToken: BigInt(1),
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: mediawikiAccountFencingCounters.userId,
      set: {
        lastFencingToken: sql`${mediawikiAccountFencingCounters.lastFencingToken} + 1`,
        updatedAt: now,
      },
    })
    .returning({
      token: mediawikiAccountFencingCounters.lastFencingToken,
    });

  const token = rows[0]?.token;
  if (typeof token === "bigint") {
    return token;
  }
  return BigInt(token ?? 1);
}

export async function acquireDistributedCreationLock(
  userId: string,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<AcquiredLock> {
  const ownerToken = crypto.randomUUID();

  return db.transaction(async (tx) => {
    const existingRows = await tx
      .select({
        id: mediawikiAccountCreationLocks.id,
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
        isExpired: sql<boolean>`${mediawikiAccountCreationLocks.expiresAt} <= now()`,
      })
      .from(mediawikiAccountCreationLocks)
      .where(eq(mediawikiAccountCreationLocks.userId, userId))
      .for("update")
      .limit(1);

    const existing = existingRows[0];
    if (existing && !existing.isExpired) {
      return {
        acquired: false,
        ownerToken,
        fencingToken: BigInt(existing.fencingToken),
      };
    }

    const fencingToken = await allocateNextFencingToken(userId, tx);

    if (existing) {
      const updated = await tx
        .update(mediawikiAccountCreationLocks)
        .set({
          ownerToken,
          fencingToken,
          expiresAt: sql`now() + (${ttlMs} * interval '1 millisecond')`,
        })
        .where(
          and(
            eq(mediawikiAccountCreationLocks.userId, userId),
            sql`${mediawikiAccountCreationLocks.expiresAt} <= now()`,
          ),
        )
        .returning({ id: mediawikiAccountCreationLocks.id });

      return {
        acquired: updated.length > 0,
        ownerToken,
        fencingToken,
      };
    }

    const inserted = await tx
      .insert(mediawikiAccountCreationLocks)
      .values({
        userId,
        ownerToken,
        fencingToken,
        expiresAt: sql`now() + (${ttlMs} * interval '1 millisecond')`,
      })
      .onConflictDoNothing({
        target: mediawikiAccountCreationLocks.userId,
      })
      .returning({ id: mediawikiAccountCreationLocks.id });

    return {
      acquired: inserted.length > 0,
      ownerToken,
      fencingToken,
    };
  });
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

export async function assertLeaseTokenActiveInTx(
  tx: DbTransaction,
  userId: string,
  lease: LeaseGuard,
  ownerToken?: string,
): Promise<void> {
  lease.throwIfLostLocally();

  const rows = await tx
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
    .for("update")
    .limit(1);

  lease.throwIfLostLocally();

  const activeLock = rows[0];
  if (!activeLock || BigInt(activeLock.fencingToken) !== lease.fencingToken) {
    throw new DistributedLockLostError();
  }

  if (ownerToken !== undefined && activeLock.ownerToken !== ownerToken) {
    throw new DistributedLockLostError();
  }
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

export function startLockRenewalLoop(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
  ttlMs = CREATION_LOCK_TTL_MS,
): { lease: LeaseGuard; stop: () => void } {
  const controller = new AbortController();
  let lost = false;
  let renewing = false;
  let renewalStartedAtMs: number | null = null;
  let stopped = false;
  let leaseExpiresAtMs = Date.now() + ttlMs;
  let renewalTimeoutId: ReturnType<typeof setTimeout> | null = null;

  const clearRenewalTimeout = () => {
    if (renewalTimeoutId !== null) {
      clearTimeout(renewalTimeoutId);
      renewalTimeoutId = null;
    }
  };

  const markLost = () => {
    if (!lost) {
      lost = true;
      renewing = false;
      renewalStartedAtMs = null;
      clearRenewalTimeout();
      controller.abort(new DistributedLockLostError());
    }
  };

  const evaluateWatchdog = () => {
    if (stopped || lost) {
      return;
    }

    const now = Date.now();
    const renewalTimedOut =
      renewing &&
      renewalStartedAtMs !== null &&
      now - renewalStartedAtMs >= RENEWAL_CONFIRMATION_TIMEOUT_MS;

    const pastGraceMargin =
      leaseExpiresAtMs - now <= CREATION_LOCK_GRACE_MARGIN_MS;

    if (renewalTimedOut || pastGraceMargin) {
      markLost();
    }
  };

  const timer = setInterval(() => {
    if (stopped || lost) {
      return;
    }

    evaluateWatchdog();
    if (lost || renewing) {
      return;
    }

    renewing = true;
    renewalStartedAtMs = Date.now();
    clearRenewalTimeout();

    // Watchdog independente da Promise: se não confirmar dentro do prazo, aborta o lease.
    renewalTimeoutId = setTimeout(() => {
      if (!stopped && !lost && renewing) {
        markLost();
      }
    }, RENEWAL_CONFIRMATION_TIMEOUT_MS);
    renewalTimeoutId.unref?.();

    void renewDistributedCreationLock(
      userId,
      ownerToken,
      fencingToken,
      ttlMs,
      controller.signal,
    )
      .then((result: RenewLockResult) => {
        if (stopped || lost) {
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

          if (leaseExpiresAtMs - Date.now() <= CREATION_LOCK_GRACE_MARGIN_MS) {
            markLost();
          }
        }
      })
      .catch(() => {
        if (!stopped && !lost) {
          markLost();
        }
      })
      .finally(() => {
        clearRenewalTimeout();
        renewing = false;
        renewalStartedAtMs = null;
      });
  }, CREATION_LOCK_RENEW_INTERVAL_MS);

  const watchdogTimer = setInterval(
    evaluateWatchdog,
    WATCHDOG_CHECK_INTERVAL_MS,
  );

  timer.unref?.();
  watchdogTimer.unref?.();

  return {
    lease: {
      fencingToken,
      signal: controller.signal,
      isValid: () => !lost && !stopped,
      throwIfLostLocally: () => {
        if (lost) {
          throw new DistributedLockLostError();
        }
      },
      assertActiveInDb: async () => {
        if (lost) {
          throw new DistributedLockLostError();
        }
        const active = await verifyLeaseOwnershipInDb(
          userId,
          ownerToken,
          fencingToken,
        );
        if (!active) {
          markLost();
          throw new DistributedLockLostError();
        }
      },
    },
    stop: () => {
      stopped = true;
      clearRenewalTimeout();
      clearInterval(timer);
      clearInterval(watchdogTimer);
      if (!controller.signal.aborted) {
        controller.abort();
      }
    },
  };
}

export async function releaseDistributedCreationLock(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
): Promise<void> {
  try {
    await db
      .delete(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          eq(mediawikiAccountCreationLocks.ownerToken, ownerToken),
          eq(mediawikiAccountCreationLocks.fencingToken, fencingToken),
        ),
      );
  } catch (err) {
    console.warn("[MediaWiki] Falha ao liberar lock distribuído:", {
      userId,
      fencingToken: fencingToken.toString(),
      err,
    });
  }
}
