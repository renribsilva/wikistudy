import "server-only";
import crypto from "node:crypto";
import { eq, lt, sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { rateLimits } from "@/app/lib/databases/wikistudy-database/schema";

/** Linhas sem atividade há mais que isto são apagadas (maior janela: 24h). */
const STALE_AFTER_HOURS = 24;

/** Chance de limpar linhas antigas a cada chamada. */
const CLEANUP_PROBABILITY = 0.02;

export type RateLimitScope = "ip" | "email" | "user";

export type RateLimitResult = {
  /** `false` quando a tentativa passou do máximo da janela. */
  allowed: boolean;
  /** Tentativas contadas na janela, incluindo esta. */
  count: number;
  /** Segundos até a janela reiniciar (para a mensagem ao usuário). */
  retryAfterSeconds: number;
};

function getSecret(): Buffer {
  const secret = process.env.EMAIL_LOOKUP_SECRET?.trim();
  if (!secret) {
    throw new Error("EMAIL_LOOKUP_SECRET não configurada.");
  }
  return Buffer.from(secret, "utf8");
}

/**
 * Monta a chave de um contador: `action:scope:hmac(identifier)`.
 *
 * O identificador (IP, e-mail normalizado ou id) passa por HMAC com um
 * prefixo próprio, então o banco não guarda dado pessoal e os valores não
 * se confundem com o blind index de e-mail.
 */
export function rateLimitKey(
  action: string,
  scope: RateLimitScope,
  identifier: string,
): string {
  const digest = crypto
    .createHmac("sha256", getSecret())
    .update(`rate-limit:${scope}:${identifier}`)
    .digest("hex");
  return `${action}:${scope}:${digest}`;
}

/**
 * Texto curto para "tente novamente em ...", arredondando para cima.
 */
export function formatRetryAfter(seconds: number): string {
  if (seconds <= 60) return "1 minuto";
  if (seconds < 3600) return `${Math.ceil(seconds / 60)} minutos`;

  const hours = Math.ceil(seconds / 3600);
  return hours === 1 ? "1 hora" : `${hours} horas`;
}

/**
 * Zera o contador de uma chave (por exemplo, depois de um login correto).
 * Falhas são só registradas: o contador expira sozinho de qualquer forma.
 */
export async function resetRateLimit(params: {
  action: string;
  scope: RateLimitScope;
  identifier: string;
}): Promise<void> {
  try {
    const key = rateLimitKey(params.action, params.scope, params.identifier);
    await db.delete(rateLimits).where(eq(rateLimits.key, key));
  } catch (err) {
    console.error("[rate-limit] falha ao zerar contador:", err);
  }
}

/**
 * Consulta o contador de uma chave SEM contar uma tentativa.
 *
 * Serve para limites que só devem ser consumidos quando algo de fato
 * acontece (por exemplo, uma conta criada), e não a cada tentativa:
 * consulte antes com esta função e conte depois com `checkRateLimit`.
 *
 * `allowed` é `true` enquanto ainda couber mais uma ocorrência na janela.
 * Se o banco falhar, libera e registra o erro (como `checkRateLimit`).
 */
export async function peekRateLimit(params: {
  action: string;
  scope: RateLimitScope;
  identifier: string;
  max: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const { action, scope, identifier, max, windowSeconds } = params;

  try {
    const key = rateLimitKey(action, scope, identifier);
    const windowInterval = sql`(${windowSeconds}::int * interval '1 second')`;
    const expired = sql`${rateLimits.windowStart} < now() - ${windowInterval}`;

    const [row] = await db
      .select({
        count: sql<number>`CASE WHEN ${expired} THEN 0 ELSE ${rateLimits.count} END`,
        retryAfter: sql<number>`greatest(0, ceil(extract(epoch from (${rateLimits.windowStart} + ${windowInterval} - now()))))::int`,
      })
      .from(rateLimits)
      .where(eq(rateLimits.key, key))
      .limit(1);

    if (!row) {
      return { allowed: true, count: 0, retryAfterSeconds: 0 };
    }

    return {
      allowed: row.count < max,
      count: row.count,
      retryAfterSeconds: row.retryAfter,
    };
  } catch (err) {
    console.error("[rate-limit] falha ao consultar contador:", err);
    return { allowed: true, count: 0, retryAfterSeconds: 0 };
  }
}

/**
 * Conta uma tentativa na chave e diz se ela ainda cabe no limite.
 *
 * Janela fixa: a primeira tentativa abre a janela; passado
 * `windowSeconds`, o contador recomeça em 1. A contagem é um único
 * `INSERT ... ON CONFLICT DO UPDATE`, atômico mesmo com requisições em
 * paralelo, e usa o relógio do banco.
 *
 * Toda chamada consome uma tentativa, inclusive as acima do limite.
 *
 * @remarks
 * Se o banco falhar, a tentativa é liberada (`allowed: true`) e o erro vai
 * para o log: uma falha do limitador não deve tirar o login do ar.
 */
export async function checkRateLimit(params: {
  action: string;
  scope: RateLimitScope;
  identifier: string;
  max: number;
  windowSeconds: number;
}): Promise<RateLimitResult> {
  const { action, scope, identifier, max, windowSeconds } = params;

  try {
    const key = rateLimitKey(action, scope, identifier);
    const windowInterval = sql`(${windowSeconds}::int * interval '1 second')`;
    const expired = sql`${rateLimits.windowStart} < now() - ${windowInterval}`;

    const [row] = await db
      .insert(rateLimits)
      .values({ key, count: 1 })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: {
          count: sql`CASE WHEN ${expired} THEN 1 ELSE ${rateLimits.count} + 1 END`,
          windowStart: sql`CASE WHEN ${expired} THEN now() ELSE ${rateLimits.windowStart} END`,
        },
      })
      .returning({
        count: rateLimits.count,
        retryAfter: sql<number>`greatest(0, ceil(extract(epoch from (${rateLimits.windowStart} + ${windowInterval} - now()))))::int`,
      });

    if (Math.random() < CLEANUP_PROBABILITY) {
      void db
        .delete(rateLimits)
        .where(
          lt(
            rateLimits.windowStart,
            sql`now() - (${STALE_AFTER_HOURS}::int * interval '1 hour')`,
          ),
        )
        .catch((err) => console.error("[rate-limit] limpeza falhou:", err));
    }

    return {
      allowed: row.count <= max,
      count: row.count,
      retryAfterSeconds: row.retryAfter,
    };
  } catch (err) {
    console.error("[rate-limit] falha ao contar tentativa:", err);
    return { allowed: true, count: 0, retryAfterSeconds: 0 };
  }
}
