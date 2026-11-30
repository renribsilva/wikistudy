export class LockNotAcquiredError extends Error {
  constructor(
    message = "Já existe uma criação ou recuperação de conta em andamento para este usuário.",
  ) {
    super(message);
    this.name = "LockNotAcquiredError";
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

export type AcquiredLock = {
  acquired: boolean;
  ownerToken: string;
  fencingToken: bigint;
};

export type LeaseGuard = {
  fencingToken: bigint;
  signal: AbortSignal;
  isValid: () => boolean;
  throwIfLostLocally: () => void;
  assertActiveInDb: () => Promise<void>;
};

export type LeaseWatchdogOptions = {
  getLeaseExpiresAtMs: () => number;
  isRenewing: () => boolean;
  isInactive: () => boolean;
  onExpire: () => void;
};

export type LeaseWatchdog = {
  onRenewalStart: (startedAtMs?: number) => void;
  onRenewalEnd: () => void;
  stop: () => void;
};

export type RenewLockResult =
  | { ok: true; nextExpiresAtMs: number }
  | { ok: false; reason: "lost" | "transient_error" };
