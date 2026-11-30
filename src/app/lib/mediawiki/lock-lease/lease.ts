import {
  CREATION_LOCK_GRACE_MARGIN_MS,
  CREATION_LOCK_RENEW_INTERVAL_MS,
  CREATION_LOCK_TTL_MS,
} from "../times";
import {
  DistributedLockLostError,
  LeaseGuard,
  RenewLockResult,
} from "./classes-types";
import {
  createLeaseWatchdog,
  renewDistributedCreationLock,
  verifyLeaseOwnershipInDb,
} from "./lease-helpers";

export function startLockRenewalLoop(
  userId: string,
  ownerToken: string,
  fencingToken: bigint,
  ttlMs = CREATION_LOCK_TTL_MS,
): { lease: LeaseGuard; stop: () => void } {
  // Mecanismo do JavaScript para sinalizar cancelamento de operações assíncronas
  // (entregue à renovação e ao lease).
  const controller = new AbortController();

  let lost = false;
  let renewing = false;
  let stopped = false;
  let leaseExpiresAtMs = Date.now() + ttlMs;

  const isInactive = () => stopped || lost;

  const markLost = () => {
    if (lost) {
      return;
    }
    lost = true;
    renewing = false;
    watchdog.stop();
    controller.abort(new DistributedLockLostError());
  };

  const watchdog = createLeaseWatchdog({
    getLeaseExpiresAtMs: () => leaseExpiresAtMs,
    isRenewing: () => renewing,
    isInactive,
    onExpire: markLost,
  });

  const timer = setInterval(() => {
    if (isInactive() || renewing) {
      return;
    }

    renewing = true;
    watchdog.onRenewalStart(Date.now());

    void renewDistributedCreationLock(
      userId,
      ownerToken,
      fencingToken,
      ttlMs,
      controller.signal,
    )
      .then((result: RenewLockResult) => {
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

          if (leaseExpiresAtMs - Date.now() <= CREATION_LOCK_GRACE_MARGIN_MS) {
            markLost();
          }
        }
      })
      .catch(() => {
        if (!isInactive()) {
          markLost();
        }
      })
      .finally(() => {
        renewing = false;
        watchdog.onRenewalEnd();
      });
  }, CREATION_LOCK_RENEW_INTERVAL_MS);

  timer.unref?.();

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
    stop: () => {
      if (stopped) {
        return;
      }
      stopped = true;
      renewing = false;
      watchdog.stop();
      clearInterval(timer);
      if (!controller.signal.aborted) {
        controller.abort();
      }
    },
  };
}
