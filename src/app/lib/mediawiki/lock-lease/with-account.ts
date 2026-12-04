import { CREATION_LOCK_TTL_MS, LEASE_STOP_WAIT_MS } from "../times";
import {
  AcquiredLock,
  LeaseGuard,
  LockClock,
  LockNotAcquiredError,
} from "./classes-types";
import { startLockRenewalLoop } from "./lease";
import { acquireDistributedCreationLock } from "./lock";
import { releaseDistributedCreationLock } from "./release";

export async function withAccountLease<T>(
  userId: string,
  fn: (lease: LeaseGuard) => Promise<T>,
  clock: LockClock,
  ttlMs = CREATION_LOCK_TTL_MS,
): Promise<T> {
  const lock: AcquiredLock = await acquireDistributedCreationLock(
    userId,
    ttlMs,
  );

  if (!lock.acquired) {
    throw new LockNotAcquiredError();
  }

  let stopLoop:
    | ((stopOptions?: { waitForInFlightMs?: number }) => Promise<void>)
    | undefined;
  let primaryError: unknown;
  let hasPrimaryError = false;

  try {
    const { lease, stop, ready } = startLockRenewalLoop(
      userId,
      lock.ownerToken,
      lock.fencingToken,
      {
        ttlMs,
        clock,
        initialExpiresAtMs: lock.expiresAtMs,
      },
    );
    stopLoop = stop;

    await ready;
    return await fn(lease);
  } catch (err) {
    primaryError = err;
    hasPrimaryError = true;
    throw err;
  } finally {
    if (stopLoop) {
      try {
        await stopLoop({
          waitForInFlightMs: LEASE_STOP_WAIT_MS,
        });
      } catch (stopErr) {
        if (!hasPrimaryError) {
          primaryError = stopErr;
          hasPrimaryError = true;
        } else {
          console.error(
            "[withAccountLease] Falha ao parar loop de renovação:",
            stopErr,
          );
        }
      }
    }

    try {
      await releaseDistributedCreationLock(
        userId,
        lock.ownerToken,
        lock.fencingToken,
      );
    } catch (releaseErr) {
      if (!hasPrimaryError) {
        throw releaseErr;
      }
      console.error(
        "[withAccountLease] Falha ao liberar lock no final:",
        releaseErr,
      );
    }

    if (hasPrimaryError) {
      throw primaryError;
    }
  }
}
