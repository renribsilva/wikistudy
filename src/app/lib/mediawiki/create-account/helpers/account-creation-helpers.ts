import { db } from "@/app/lib/databases/wikistudy-database/db";
import { LeaseGuard } from "../../classes-types";
import {
  mediawikiAccountCreationLocks,
  mediawikiAccountPending,
} from "@/app/lib/databases/wikistudy-database/schema";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { DistributedLockLostError } from "../../lock-lease/classes-types";
import {
  grantSysopGroupToColab,
  hasSysopGroupInMediaWiki,
  lookupMediaWikiUser,
} from "../../auth-account/mw-bureau";
import {
  RECONCILE_OPERATION_TIMEOUT_MS,
  RECONCILE_STATEMENT_TIMEOUT_MS,
  STALE_CREATING_MS,
} from "../../times";
import { recordPendingStatusBestEffort } from "../account-pending";
import { loginBureaucratSession } from "../../auth-account/mw-auth";
import { fetchMediaWikiUserIdBestEffort } from "../account-fetch";
import { runWithLease } from "./account-flow-helpers";
import { MediaWikiAccountCreationResult } from "../../auth-account/helpers/classes-types";
import { awaitWithAbortSignal } from "../../lock-lease/helpers/await-with-abort-signal";

const AUTO_GRANT_SYSOP = false;

function parseFencingToken(candidate: unknown): bigint | null {
  if (typeof candidate === "bigint") {
    return candidate > BigInt(0) ? candidate : null;
  }

  if (typeof candidate === "number") {
    if (!Number.isSafeInteger(candidate) || candidate <= 0) {
      return null;
    }
    return BigInt(candidate);
  }

  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!/^\d+$/.test(trimmed)) {
      return null;
    }
    try {
      const parsed = BigInt(trimmed);
      return parsed > BigInt(0) ? parsed : null;
    } catch {
      return null;
    }
  }

  return null;
}

export function extractSnapshotFencingToken(snapshot: unknown): bigint | null {
  if (!snapshot || typeof snapshot !== "object") {
    return null;
  }
  const record = snapshot as {
    fencingToken?: unknown;
    leaseFencingToken?: unknown;
    lockFencingToken?: unknown;
    lastFencingToken?: unknown;
  };
  return parseFencingToken(
    record.fencingToken ??
      record.leaseFencingToken ??
      record.lockFencingToken ??
      record.lastFencingToken,
  );
}

export async function reconcilePendingAccountAsCreatedInTx(
  userId: string,
  username: string,
  lease: LeaseGuard,
): Promise<void> {
  lease.throwIfLostLocally();

  const timeoutSignal = AbortSignal.timeout(RECONCILE_OPERATION_TIMEOUT_MS);

  const txPromise = db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT set_config(
        'statement_timeout',
        ${String(RECONCILE_STATEMENT_TIMEOUT_MS)},
        true
      )`,
    );

    lease.throwIfLostLocally();

    const lockRows = await tx
      .select({
        fencingToken: mediawikiAccountCreationLocks.fencingToken,
      })
      .from(mediawikiAccountCreationLocks)
      .where(
        and(
          eq(mediawikiAccountCreationLocks.userId, userId),
          sql`${mediawikiAccountCreationLocks.expiresAt} > clock_timestamp()`,
        ),
      )
      .for("update")
      .limit(1);

    lease.throwIfLostLocally();

    const activeToken = parseFencingToken(lockRows[0]?.fencingToken);

    if (!activeToken || activeToken !== lease.fencingToken) {
      throw new DistributedLockLostError();
    }

    const updatedRows = await tx
      .update(mediawikiAccountPending)
      .set({
        mwUsername: username,
        status: "CREATED",
        lastFencingToken: lease.fencingToken,
        updatedAt: sql`now()`,
      })
      .where(
        and(
          eq(mediawikiAccountPending.userId, userId),
          or(
            isNull(mediawikiAccountPending.lastFencingToken),
            lte(mediawikiAccountPending.lastFencingToken, lease.fencingToken),
          ),
        ),
      )
      .returning({ userId: mediawikiAccountPending.userId });

    if (updatedRows.length === 0) {
      throw new DistributedLockLostError();
    }
  });

  // Evita rejeição não tratada caso o timeout aconteça primeiro.
  txPromise.catch(() => {});

  await awaitWithAbortSignal(txPromise, timeoutSignal);
}

export function isStaleCreatingSnapshot(
  snapshot: unknown,
  currentFencingToken: bigint | undefined,
  dbNowMs: number,
): boolean {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const record = snapshot as {
    status?: unknown;
    updatedAt?: unknown;
    createdAt?: unknown;
  };
  if (record.status !== "CREATING") {
    return false;
  }

  const snapshotToken = extractSnapshotFencingToken(snapshot);
  if (
    snapshotToken !== null &&
    currentFencingToken !== undefined &&
    currentFencingToken > snapshotToken
  ) {
    return true;
  }

  const rawDate = record.updatedAt ?? record.createdAt;
  if (!rawDate) {
    return false;
  }

  const timestamp =
    rawDate instanceof Date
      ? rawDate.getTime()
      : typeof rawDate === "string" || typeof rawDate === "number"
        ? new Date(rawDate).getTime()
        : Number.NaN;

  if (Number.isNaN(timestamp)) {
    return false;
  }

  return dbNowMs - timestamp >= STALE_CREATING_MS;
}

export function hasMissingLocalCredentialsSnapshot(snapshot: unknown): boolean {
  if (!snapshot || typeof snapshot !== "object") {
    return false;
  }
  const record = snapshot as {
    status?: unknown;
    mwUsername?: unknown;
    mwPasswordEncrypted?: unknown;
  };
  const hasUsername =
    typeof record.mwUsername === "string" &&
    record.mwUsername.trim().length > 0;
  const hasEncryptedPassword =
    typeof record.mwPasswordEncrypted === "string" &&
    record.mwPasswordEncrypted.trim().length > 0;

  return (
    (record.status === "CREATED" || record.status === "UNKNOWN") &&
    (!hasUsername || !hasEncryptedPassword)
  );
}

export function normalizeMediaWikiUsernameForComparison(
  username: string,
): string {
  const collapsed = username.trim().replace(/_/g, " ").replace(/\s+/g, " ");
  if (!collapsed) {
    return "";
  }
  return collapsed.charAt(0).toUpperCase() + collapsed.slice(1);
}

export function extractSnapshotMwUserId(snapshot: unknown): number | null {
  if (!snapshot || typeof snapshot !== "object") {
    return null;
  }
  const record = snapshot as { mwUserId?: unknown; mw_user_id?: unknown };
  const candidate = record.mwUserId ?? record.mw_user_id;
  if (
    typeof candidate === "number" &&
    Number.isSafeInteger(candidate) &&
    candidate > 0
  ) {
    return candidate;
  }
  if (typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (/^\d+$/.test(trimmed)) {
      const parsed = Number(trimmed);
      if (Number.isSafeInteger(parsed) && parsed > 0) {
        return parsed;
      }
    }
  }
  return null;
}

export async function ensureReconcileAccount(params: {
  userId: string;
  username: string;
  password: string;
  expectedMwUserId?: number | null;
  lease: LeaseGuard;
  logContext: string;
}): Promise<MediaWikiAccountCreationResult> {
  const {
    userId,
    username,
    password,
    expectedMwUserId = null,
    lease,
    logContext,
  } = params;

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  if (expectedMwUserId !== null && expectedMwUserId !== undefined) {
    const identityLookup = await runWithLease(
      lease,
      () => lookupMediaWikiUser(username, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (identityLookup.status === "inconclusive") {
      console.warn(
        "[MediaWiki] Consulta de identidade inconclusiva antes de reconciliar conta; bloqueando operação:",
        {
          userId,
          username,
          expectedMwUserId,
          reason: identityLookup.error,
          fencingToken: lease.fencingToken.toString(),
        },
      );

      return {
        ok: false,
        stage: "login",
        failure: "transport",
        status: 502,
        error:
          "Não foi possível confirmar a identidade da conta no MediaWiki antes de concluir a reconciliação.",
      };
    }

    if (identityLookup.status !== "found" || identityLookup.userId === null) {
      console.warn(
        "[MediaWiki] Identidade da conta não confirmada via lookup antes da reconciliação; bloqueando operação:",
        {
          userId,
          username,
          expectedMwUserId,
          lookupStatus: identityLookup.status,
          fetchedMwUserId:
            identityLookup.status === "found" ? identityLookup.userId : null,
          fencingToken: lease.fencingToken.toString(),
        },
      );

      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: 502,
        error:
          "Não foi possível confirmar o identificador da conta no MediaWiki para validar o registro anterior.",
      };
    }

    if (identityLookup.userId !== expectedMwUserId) {
      console.error(
        "[MediaWiki] Divergência de mwUserId durante reconciliação; bloqueando vinculação:",
        {
          userId,
          username,
          expectedMwUserId,
          fetchedMwUserId: identityLookup.userId,
          fencingToken: lease.fencingToken.toString(),
        },
      );

      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: 409,
        error:
          "A identidade da conta no MediaWiki diverge do registro pendente. A concessão de permissões foi bloqueada.",
      };
    }
  }

  if (AUTO_GRANT_SYSOP) {
    const bureaucratCookieJar = new Map<string, string>();
    const bureaucratLogin = await runWithLease(
      lease,
      () => loginBureaucratSession(bureaucratCookieJar, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (bureaucratLogin.ok === false) {
      if (bureaucratLogin.status === 500) {
        await recordPendingStatusBestEffort(
          userId,
          "FAILED",
          lease,
          "bureaucrat_env_missing",
        );
      }
      return {
        ok: false,
        stage: "login",
        failure: "rejected",
        status: bureaucratLogin.status,
        error: bureaucratLogin.error,
      };
    }

    const initialGroupsCheck = await runWithLease(
      lease,
      () => hasSysopGroupInMediaWiki(username, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (initialGroupsCheck.ok === false) {
      return {
        ok: false,
        stage: "login",
        failure: "transport",
        status: 502,
        error: initialGroupsCheck.error,
      };
    }

    if (!initialGroupsCheck.hasSysop) {
      const sysopGrant = await runWithLease(
        lease,
        () =>
          grantSysopGroupToColab(username, bureaucratCookieJar, lease.signal),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (sysopGrant.ok === false) {
        return {
          ok: false,
          stage: "login",
          failure: "rejected",
          status: 502,
          error: sysopGrant.error,
        };
      }

      const confirmedGroupsCheck = await runWithLease(
        lease,
        () => hasSysopGroupInMediaWiki(username, lease.signal),
        { confirmDbBefore: true, confirmDbAfter: true },
      );

      if (confirmedGroupsCheck.ok === false || !confirmedGroupsCheck.hasSysop) {
        return {
          ok: false,
          stage: "login",
          failure: "rejected",
          status: 502,
          error:
            confirmedGroupsCheck.ok === false
              ? confirmedGroupsCheck.error
              : `A permissão sysop não foi confirmada nos grupos de "${username}" após a concessão.`,
        };
      }
    }
  }

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();
  await reconcilePendingAccountAsCreatedInTx(userId, username, lease);

  const mwUserId =
    expectedMwUserId ??
    (await fetchMediaWikiUserIdBestEffort(
      username,
      lease,
      "ensureReconcileAccount",
    ));

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  console.info(`[MediaWiki] Conta reconciliada com sucesso (${logContext}):`, {
    userId,
    username,
    mwUserId,
    fencingToken: lease.fencingToken.toString(),
  });

  return {
    ok: true,
    authenticatedUsername: username,
    account: {
      username,
      password,
      mwUserId,
      alreadyVerified: true,
    },
  };
}
