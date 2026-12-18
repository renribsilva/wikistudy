// Tempo após o qual uma operação marcada como CREATING pode ser
// considerada obsoleta.
export const STALE_CREATING_MS = 2 * 60 * 1000;

// Tempo máximo de cada requisição ao MediaWiki.
// Deve ficar bem abaixo do `maxDuration` das rotas (60 s): assim uma chamada
// travada falha com erro tratado em vez de a função ser encerrada pela
// plataforma, o que deixaria o estado da criação ambíguo.
export const MW_REQUEST_TIMEOUT_MS = 20_000;

// Tempo de validade do lease de criação de conta no PostgreSQL.
export const CREATION_LOCK_TTL_MS = 180_000;

// Intervalo entre as tentativas de renovação do lease.
// Deve ser suficientemente menor que o TTL para permitir novas tentativas
// antes de sua expiração.
export const CREATION_LOCK_RENEW_INTERVAL_MS = 30_000;

// Margem de segurança considerada ao avaliar a validade do lease,
// evitando operar próximo demais do instante previsto para sua expiração.
export const CREATION_LOCK_GRACE_MARGIN_MS = 45_000;

// Tempo máximo para confirmar uma renovação do lease.
// Limitado pelo intervalo entre renovações para evitar que uma confirmação se
// prolongue até a próxima tentativa.
export const RENEWAL_CONFIRMATION_TIMEOUT_MS = Math.min(
  CREATION_LOCK_RENEW_INTERVAL_MS,
  18_000,
);

// Tempo máximo de execução da instrução SQL de renovação.
// É menor que o timeout de confirmação, reservando tempo para o encerramento
// da operação.
export const RENEWAL_STATEMENT_TIMEOUT_MS = Math.max(
  1_000,
  Math.min(RENEWAL_CONFIRMATION_TIMEOUT_MS - 8_000, 10_000),
);

// Tempo máximo da operação completa de renovação, incluindo aquisição
// de conexão, transação e cleanup. Reserva 5 segundos para resolução da
// Promise e execução do event loop.
export const RENEWAL_OPERATION_TIMEOUT_MS = Math.max(
  1_000,
  RENEWAL_CONFIRMATION_TIMEOUT_MS - 5_000,
);

// Intervalo entre as verificações periódicas do watchdog,
// responsável por detectar problemas na manutenção do lease.
export const WATCHDOG_CHECK_INTERVAL_MS = 5_000;

// Tempo máximo de espera pelo encerramento da rotina de renovação do lease.
export const LEASE_STOP_WAIT_MS = 5_000;

// Limite de execução da instrução SQL usada para consultar o relógio
// do PostgreSQL.
export const CLOCK_READ_STATEMENT_TIMEOUT_MS = 5_000;

// Limite da operação completa de leitura do relógio do PostgreSQL,
// incluindo aquisição de conexão e demais etapas necessárias.
export const CLOCK_READ_OPERATION_TIMEOUT_MS = 8_000;

// Limite de execução da instrução SQL responsável por liberar o lease.
export const RELEASE_STATEMENT_TIMEOUT_MS = 5_000;

// Limite da operação completa de liberação do lease,
// incluindo aquisição de conexão, execução e cleanup.
export const RELEASE_OPERATION_TIMEOUT_MS = 8_000;

// Limite de execução da instrução SQL responsável por verificar
// a propriedade e a validade do lease.
export const LEASE_VERIFY_STATEMENT_TIMEOUT_MS = 5_000;

// Limite da operação completa de verificação,
// incluindo aquisição de conexão e execução da transação.
export const LEASE_VERIFY_OPERATION_TIMEOUT_MS = 8_000;

// Limite de execução das instruções SQL responsáveis pela aquisição do lease.
export const ACQUIRE_STATEMENT_TIMEOUT_MS = 5_000;

// Limite da operação completa de aquisição,
// incluindo aquisição de conexão, transação e cleanup.
export const ACQUIRE_OPERATION_TIMEOUT_MS = 8_000;

// Limite de execução das instruções SQL da reconciliação.
export const RECONCILE_STATEMENT_TIMEOUT_MS = 5_000;

// Limite da operação completa de reconciliação,
// incluindo aquisição de conexão e transação.
export const RECONCILE_OPERATION_TIMEOUT_MS = 8_000;

export const PENDING_STALE_CHECK_STATEMENT_TIMEOUT_MS = 5_000;
export const PENDING_STALE_CHECK_OPERATION_TIMEOUT_MS = 8_000;
