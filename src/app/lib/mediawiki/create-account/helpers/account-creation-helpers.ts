import { db } from "@/app/lib/database/db";
import { LeaseGuard } from "../../classes-types";
import {
  mediawikiAccountCreationLocks,
  mediawikiAccountPending,
} from "@/app/lib/database/schema";
import { and, eq, isNull, lte, or, sql } from "drizzle-orm";
import { DistributedLockLostError } from "../../lock-lease/classes-types";
import {
  fetchMediaWikiUserId,
  grantSysopGroupToColab,
  hasSysopGroupInMediaWiki,
  lookupMediaWikiUser,
} from "../../auth-account/mw-bureau";
import { STALE_CREATING_MS } from "../../times";
import { recordPendingStatusBestEffort } from "../account-pending";
import type { CreateMwAccountResult } from "../account-creation";
import { loginBureaucratSession } from "../../auth-account/mw-auth";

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

  await db.transaction(async (tx) => {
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
        updatedAt: new Date(),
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
}

export async function runExternalWithLease<T>(
  lease: LeaseGuard,
  operation: () => Promise<T>,
  options?: { confirmDbBefore?: boolean; confirmDbAfter?: boolean },
): Promise<T> {
  lease.throwIfLostLocally();
  if (options?.confirmDbBefore) {
    await lease.assertActiveInDb();
  }

  try {
    const result = await operation();
    lease.throwIfLostLocally();
    if (options?.confirmDbAfter) {
      await lease.assertActiveInDb();
    }
    return result;
  } catch (err) {
    if (err instanceof DistributedLockLostError || lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    lease.throwIfLostLocally();
    throw err;
  }
}

export async function fetchMediaWikiUserIdBestEffort(
  username: string,
  lease: LeaseGuard,
): Promise<number | null> {
  try {
    return await runExternalWithLease(
      lease,
      () => fetchMediaWikiUserId(username, lease.signal),
      { confirmDbAfter: true },
    );
  } catch (err) {
    if (err instanceof DistributedLockLostError || lease.signal.aborted) {
      throw new DistributedLockLostError();
    }
    console.warn(
      "[MediaWiki] Falha não bloqueante ao obter mwUserId; prosseguindo com null:",
      {
        username,
        fencingToken: lease.fencingToken.toString(),
        error: err instanceof Error ? err.message : String(err),
      },
    );
    return null;
  }
}

export function isStaleCreatingSnapshot(
  snapshot: unknown,
  currentFencingToken?: bigint,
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

  return Date.now() - timestamp >= STALE_CREATING_MS;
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

export async function ensureSysopAndReconcileAccount(params: {
  userId: string;
  username: string;
  password: string;
  expectedMwUserId?: number | null;
  lease: LeaseGuard;
  logContext: string;
}): Promise<CreateMwAccountResult> {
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
    const identityLookup = await runExternalWithLease(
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
        status: 502,
        error:
          "Não foi possível confirmar a identidade da conta no MediaWiki antes de concluir a reconciliação.",
        details: {
          username,
          expectedMwUserId,
          reason: "identity_lookup_inconclusive",
          lookupError: identityLookup.error,
        },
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
        status: 502,
        error:
          "Não foi possível confirmar o identificador da conta no MediaWiki para validar o registro anterior.",
        details: {
          username,
          expectedMwUserId,
          reason: "identity_lookup_missing_userid",
        },
      };
    }

    if (identityLookup.userId !== expectedMwUserId) {
      console.error(
        "[MediaWiki] Divergência de mwUserId durante reconciliação; bloqueando concessão de sysop e vinculação:",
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
        status: 409,
        error:
          "A identidade da conta no MediaWiki diverge do registro pendente. A concessão de permissões foi bloqueada.",
        details: {
          username,
          expectedMwUserId,
          fetchedMwUserId: identityLookup.userId,
          reason: "mw_userid_mismatch",
        },
      };
    }
  }

  const bureaucratCookieJar = new Map<string, string>();
  const bureaucratLogin = await runExternalWithLease(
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
      status: bureaucratLogin.status,
      error: bureaucratLogin.error,
      ...(bureaucratLogin.details !== undefined
        ? { details: bureaucratLogin.details }
        : {}),
    };
  }

  const initialGroupsCheck = await runExternalWithLease(
    lease,
    () => hasSysopGroupInMediaWiki(username, lease.signal),
    { confirmDbBefore: true, confirmDbAfter: true },
  );

  if (initialGroupsCheck.ok === false) {
    return {
      ok: false,
      status: 502,
      error: initialGroupsCheck.error,
    };
  }

  if (!initialGroupsCheck.hasSysop) {
    const sysopGrant = await runExternalWithLease(
      lease,
      () => grantSysopGroupToColab(username, bureaucratCookieJar, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (sysopGrant.ok === false) {
      return {
        ok: false,
        status: 502,
        error: sysopGrant.error,
        ...(sysopGrant.details !== undefined
          ? { details: sysopGrant.details }
          : {}),
      };
    }

    const confirmedGroupsCheck = await runExternalWithLease(
      lease,
      () => hasSysopGroupInMediaWiki(username, lease.signal),
      { confirmDbBefore: true, confirmDbAfter: true },
    );

    if (confirmedGroupsCheck.ok === false || !confirmedGroupsCheck.hasSysop) {
      return {
        ok: false,
        status: 502,
        error:
          confirmedGroupsCheck.ok === false
            ? confirmedGroupsCheck.error
            : `A permissão sysop não foi confirmada nos grupos de "${username}" após a concessão.`,
      };
    }
  }

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();
  await reconcilePendingAccountAsCreatedInTx(userId, username, lease);

  const mwUserId =
    expectedMwUserId ?? (await fetchMediaWikiUserIdBestEffort(username, lease));

  lease.throwIfLostLocally();
  await lease.assertActiveInDb();

  console.info(
    `[MediaWiki] Conta reconciliada com permissão sysop confirmada (${logContext}):`,
    {
      userId,
      username,
      mwUserId,
      fencingToken: lease.fencingToken.toString(),
    },
  );

  return {
    ok: true,
    account: {
      username,
      password,
      mwUserId,
      alreadyVerified: true,
    },
  };
}
