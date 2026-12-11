import { sql } from "drizzle-orm";
import {
  bigint,
  integer,
  pgTable,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { OptionalTheme } from "../themes/themes-config";

/**
 * Lista de papéis de acesso permitidos para usuários na aplicação.
 *
 * - `"user"`: usuário padrão.
 * - `"colab"`: colaborador com permissões adicionais.
 * - `"admin"`: administrador do sistema.
 */
export const USER_ROLES = ["user", "colab", "admin"] as const;

/**
 * Tipo union derivado de {@link USER_ROLES} representando o papel de
 * um usuário.
 */
export type UserRole = (typeof USER_ROLES)[number];

/**
 * Estados persistidos do ciclo de criação de conta no MediaWiki por usuário.
 *
 * - `"PREPARED"`: credenciais geradas e cifradas; criação ainda não iniciada.
 * - `"CREATING"`: requisição de criação em andamento com lease ativo.
 * - `"UNKNOWN"`: resultado ambíguo (timeout, falha de rede ou perda de lock
 *   após envio); exige reconciliação.
 * - `"CREATED"`: conta criada ou autenticada com sucesso na wiki.
 * - `"FAILED"`: falha definitiva e não ambígua na criação ou reconciliação.
 */
export const MEDIAWIKI_CREATION_STATUSES = [
  "PREPARED",
  "CREATING",
  "UNKNOWN",
  "CREATED",
  "FAILED",
] as const;

/**
 * Tipo union derivado de {@link MEDIAWIKI_CREATION_STATUSES}.
 */
export type MediawikiCreationStatus =
  (typeof MEDIAWIKI_CREATION_STATUSES)[number];

/**
 * Tabela `users` no PostgreSQL (via Drizzle ORM).
 *
 * Armazena os registros de usuários da aplicação, incluindo identificador
 * UUIDv7 gerado nativamente pelo Postgres 18+, credenciais, avatar, papel de
 * acesso e data de criação.
 *
 * @remarks
 * - A coluna `id` usa UUIDv7 para evitar enumeração sequencial mantendo
 *   ordenação cronológica.
 * - O e-mail não é armazenado em texto puro: `emailBlindIndex` guarda
 *   o HMAC-SHA256
 *   determinístico para busca/unicidade e `emailEncrypted` guarda o valor
 *   cifrado com AES-256-GCM.
 * - A coluna `password` armazena um **hash** seguro bcrypt ou fica `null`
 *   quando a conta entra apenas via OAuth (Google).
 * - A coluna `avatarFace` (`avatar_face`) guarda o índice (`1` a `6`) da
 *   face SVG selecionada pelo usuário.
 * - A coluna `role` define o nível de permissão do usuário (`user`, `colab`
 *   ou `admin`) e deve ser validada no servidor.
 * - Evite retornar `password`, `emailEncrypted` ou `emailBlindIndex`
 *   desnecessariamente em consultas públicas ou respostas de API/Server
 *   Actions.
 */
export const users = pgTable("users", {
  /** Identificador único ordenado por tempo do usuário (`UUID PRIMARY KEY`,
   * gerado pelo Postgres via `uuidv7()`). */
  id: uuid("id")
    .default(sql`uuidv7()`)
    .primaryKey(),

  /** Nome completo ou de exibição do usuário. */
  name: text("name").notNull(),

  /** Hash HMAC-SHA256 (com segredo no servidor) do e-mail normalizado
   * para busca e constraint `UNIQUE`. */
  emailBlindIndex: text("email_blind_index").notNull().unique(),

  /** E-mail normalizado cifrado com AES-256-GCM (não fica em texto puro
   * no banco). */
  emailEncrypted: text("email_encrypted").notNull(),

  /** Hash da senha do usuário (nunca armazenar senha em texto plano),
   * ou `null` para contas Google sem senha. */
  password: text("password"),

  /** Índice da face do avatar (`1` a `6`) exibida no menu do perfil;
   * padrão `1`. */
  avatarFace: smallint("avatar_face").default(1).notNull(),

  /** Papel do usuário na aplicação (`user`, `colab` ou `admin`); padrão
   * `'user'`. */
  role: text("role").$type<UserRole>().default("user").notNull(),

  /** Data e hora de criação do registro (preenchida automaticamente
   * pelo banco). */
  createdAt: timestamp("created_at").defaultNow().notNull(),
  sessionVersion: integer("session_version").default(0).notNull(),

  /** Tentativas erradas da senha atual na troca de senha, dentro da janela
   * que começou em `passwordAttemptsWindowStart`. */
  passwordAttempts: integer("password_attempts").default(0).notNull(),

  /** Início da janela de contagem de `passwordAttempts`; `null` sem tentativas. */
  passwordAttemptsWindowStart: timestamp("password_attempts_window_start"),

  /** Data e hora em que o e-mail foi confirmado (link de verificação,
   * redefinição de senha ou login com Google); `null` enquanto não
   * confirmado. */
  emailVerifiedAt: timestamp("email_verified_at"),
});

/**
 * Tabela `password_reset_tokens` no PostgreSQL (via Drizzle ORM).
 *
 * Armazena tokens temporários e de uso único para redefinição de senha via link
 * enviado por e-mail, vinculados ao usuário em `users`.
 *
 * @remarks
 * - Armazene apenas o **hash** (ex.: SHA-256) do token enviado por e-mail
 *   em `tokenHash`,
 *   nunca o token bruto em texto puro.
 * - Um token só deve ser considerado válido quando `usedAt` for `null` e
 *   `expiresAt`
 *   estiver no futuro.
 * - Ao remover um usuário de `users`, os tokens associados são excluídos
 *   em cascata
 *   (`onDelete: "cascade"`).
 */
export const passwordResetTokens = pgTable("password_reset_tokens", {
  /** Identificador único do registro de token (`UUID PRIMARY KEY`). */
  id: uuid("id").defaultRandom().primaryKey(),

  /** Referência ao usuário (`users.id`) dono da solicitação de redefinição;
   * remove em cascata se o usuário for excluído. */
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),

  /** Hash único do token de recuperação enviado ao e-mail do usuário. */
  tokenHash: text("token_hash").notNull().unique(),

  /** Data e hora de expiração do token; após esse instante o link perde
   * a validade. */
  expiresAt: timestamp("expires_at").notNull(),

  /** Data e hora em que o token foi utilizado; permanece `null` enquanto
   * ainda não usado. */
  usedAt: timestamp("used_at"),

  /** Data e hora de criação do registro (preenchida automaticamente
   * pelo banco). */
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Tokens de confirmação de e-mail (um por usuário).
 *
 * Guarda apenas o hash SHA-256 do token enviado por e-mail; remove em
 * cascata ao excluir o usuário.
 */
export const emailVerificationTokens = pgTable("email_verification_tokens", {
  id: uuid("id").defaultRandom().primaryKey(),

  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  tokenHash: text("token_hash").notNull().unique(),

  expiresAt: timestamp("expires_at").notNull(),

  usedAt: timestamp("used_at"),

  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Tabela `user_preferences` no PostgreSQL (via Drizzle ORM).
 *
 * Armazena preferências de interface e experiência de cada usuário,
 * isoladas da tabela principal `users`.
 *
 * @remarks
 * - Relação 1:1 com `users` via `userId` (`unique()` + `onDelete: "cascade"`).
 * - A coluna `theme` define o tema visual escolhido pelo usuário.
 */
export const userPreferences = pgTable("user_preferences", {
  /** Identificador único do registro de preferência (`UUID PRIMARY KEY`,
   * gerado pelo Postgres via `uuidv7()`). */
  id: uuid("id")
    .default(sql`uuidv7()`)
    .primaryKey(),

  /** Referência única ao usuário (`users.id`) dono das preferências;
   * remove em cascata ao excluir o usuário. */
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  /** Tema de interface escolhido pelo usuário; padrão `'tokyonight'`. */
  theme: text("theme").$type<OptionalTheme | null>(),

  /** Data e hora da última atualização da preferência. */
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const mediawikiAccounts = pgTable("mediawiki_accounts", {
  /** Identificador único do vínculo da conta MediaWiki (`UUID PRIMARY KEY`). */
  id: uuid("id").defaultRandom().primaryKey(),

  /** Referência única ao usuário (`users.id`) dono da conta na wiki; remove
   * em cascata ao excluir o usuário. */
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  /** Nome de usuário da conta criada no MediaWiki. */
  mwUsername: text("mw_username").notNull(),

  /** Identificador numérico do usuário na instância do MediaWiki
   * (`mw_user_id`), quando disponível/confirmado. */
  mwUserId: bigint("mw_user_id", { mode: "bigint" }),

  /** Senha da conta MediaWiki cifrada no servidor (ex.: AES-256-GCM);
   * nunca em texto puro. */
  mwPasswordEncrypted: text("mw_password_encrypted").notNull(),

  /** Último `fencingToken` que gravou ou atualizou este vínculo de conta. */
  lastFencingToken: bigint("last_fencing_token", { mode: "bigint" }),

  /** Data e hora de criação do registro (preenchida automaticamente
   * pelo banco). */
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

/**
 * Tabela `mediawiki_account_pending` no PostgreSQL (via Drizzle ORM).
 *
 * Armazena temporariamente as credenciais geradas e cifradas da conta MediaWiki
 * antes da chamada `action=createaccount` e da gravação definitiva em
 * `mediawiki_accounts`, permitindo recuperar a senha cifrada caso ocorra falha
 * após a criação na wiki ou durante a vinculação, além de registrar o estado
 * persistido da criação (`PREPARED`, `CREATING`, `UNKNOWN`, `CREATED`,
 * `FAILED`).
 *
 * @remarks
 * - Relação 1:1 com `users` via `userId` (`unique()` + `onDelete: "cascade"`).
 * - A coluna `mwPasswordEncrypted` guarda a senha cifrada (ex.: AES-256-GCM);
 *   nunca salve em texto puro e evite expor em respostas públicas.
 * - A coluna `status` diferencia criação não iniciada (`PREPARED`), em curso
 *   (`CREATING`), ambígua (`UNKNOWN`), concluída (`CREATED`) ou falha
 *   definitiva (`FAILED`).
 * - A coluna `lastFencingToken` registra o último fencing token associado à
 *   tentativa para correlacionar execuções concorrentes ou expiradas.
 */
export const mediawikiAccountPending = pgTable("mediawiki_account_pending", {
  /** Identificador único do registro pendente (`UUID PRIMARY KEY`). */
  id: uuid("id").defaultRandom().primaryKey(),

  /** Referência única ao usuário (`users.id`) dono da conta pendente;
   * remove em cascata ao excluir o usuário. */
  userId: uuid("user_id")
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: "cascade" }),

  /** Nome de usuário normalizado/canônico reservado para a conta no
   * MediaWiki. */
  mwUsername: text("mw_username").notNull(),

  /** Senha gerada para a conta MediaWiki cifrada no servidor
   * (ex.: AES-256-GCM); nunca em texto puro. */
  mwPasswordEncrypted: text("mw_password_encrypted").notNull(),

  /** Estado persistido da criação (`PREPARED`, `CREATING`, `UNKNOWN`,
   * `CREATED`, `FAILED`); padrão `'PREPARED'`. */
  status: text("status")
    .$type<MediawikiCreationStatus>()
    .default("PREPARED")
    .notNull(),

  /** Último `fencingToken` utilizado em tentativa de criação para este
   * registro pendente. */
  lastFencingToken: bigint("last_fencing_token", { mode: "bigint" }),

  /** Data e hora de criação do registro pendente (preenchida automaticamente
   * pelo banco). */
  createdAt: timestamp("created_at").defaultNow().notNull(),

  /** Data e hora da última atualização do registro pendente ou de seu
   * estado. */
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

/**
 * Lock distribuído renovável com fencing token por usuário para evitar criação
 * concorrente entre múltiplas instâncias sem manter transação aberta durante
 * HTTP.
 */
export const mediawikiAccountCreationLocks = pgTable(
  "mediawiki_account_creation_locks",
  {
    /** Identificador único do lock (`UUID PRIMARY KEY`). */
    id: uuid("id").defaultRandom().primaryKey(),

    /** Referência única ao usuário (`users.id`) dono do lock; remove em
     * cascata ao excluir o usuário. */
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),

    /** Identificador aleatório da sessão dona do lease atual. */
    ownerToken: text("owner_token").notNull(),

    /** Token monotônico associado à aquisição do lock para este usuário. */
    fencingToken: bigint("fencing_token", { mode: "bigint" })
      .notNull()
      .default(BigInt(1)),

    /** Data/hora de expiração do lease atual. */
    expiresAt: timestamp("expires_at").notNull(),

    /** Data/hora de criação do registro. */
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
);

/**
 * Contador monotônico por `userId` para emitir `fencingToken` estritamente
 * crescente mesmo após expiração e remoção de locks anteriores.
 */
export const mediawikiAccountFencingCounters = pgTable(
  "mediawiki_account_fencing_counters",
  {
    /** Referência ao usuário (`users.id`). */
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),

    /** Último `fencingToken` emitido para este usuário. */
    lastFencingToken: bigint("last_fencing_token", { mode: "bigint" })
      .notNull()
      .default(BigInt(0)),

    /** Data/hora da última atualização do contador. */
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
);

export const mediawikiAccountAttempts = pgTable("mediawiki_account_attempts", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  attempts: integer("attempts").notNull().default(1),
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

/**
 * Tabela `rate_limits`: contadores de tentativas por chave e janela fixa.
 *
 * A chave (`action:scope:hmac`) identifica a ação e quem a pratica (IP ou
 * e-mail); só o HMAC do identificador é guardado, nunca o IP ou o e-mail.
 * Veja `checkRateLimit` em `lib/rate-limit/rate-limit.ts`.
 */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),

  /** Tentativas contadas desde `windowStart`. */
  count: integer("count").notNull().default(0),

  /** Início da janela atual (relógio do banco). */
  windowStart: timestamp("window_start", { withTimezone: true })
    .notNull()
    .defaultNow(),
});
