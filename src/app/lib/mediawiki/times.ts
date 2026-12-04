export const STALE_CREATING_MS = 2 * 60 * 1000;

// 1min30 por requisição para cobrir cold start de instância gratuita no Render.
export const MW_REQUEST_TIMEOUT_MS = 90000;

export const CREATION_LOCK_TTL_MS = 180_000;
export const CREATION_LOCK_RENEW_INTERVAL_MS = 30_000;
export const CREATION_LOCK_GRACE_MARGIN_MS = 45_000;

export const RENEWAL_CONFIRMATION_TIMEOUT_MS = Math.min(
  CREATION_LOCK_RENEW_INTERVAL_MS,
  18_000,
);

// Aborta a query no PostgreSQL com folga antes do limite da operação e do watchdog.
export const RENEWAL_STATEMENT_TIMEOUT_MS = Math.max(
  1_000,
  Math.min(RENEWAL_CONFIRMATION_TIMEOUT_MS - 8_000, 10_000),
);

// Limite da operação completa (pool + transação + cleanup), deixando 5s de margem para resolução da Promise e event loop.
export const RENEWAL_OPERATION_TIMEOUT_MS = Math.max(
  1_000,
  RENEWAL_CONFIRMATION_TIMEOUT_MS - 5_000,
);

export const WATCHDOG_CHECK_INTERVAL_MS = 5_000;

export const LEASE_STOP_WAIT_MS = 5_000;

export const CLOCK_READ_STATEMENT_TIMEOUT_MS = 5_000;
export const CLOCK_READ_OPERATION_TIMEOUT_MS = 8_000;

export const RELEASE_STATEMENT_TIMEOUT_MS = 5_000;
export const RELEASE_OPERATION_TIMEOUT_MS = 8_000;
