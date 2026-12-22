import "server-only";

import { and, eq, ne } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import {
  mediawikiAccounts,
  users,
  type UserRole,
} from "@/app/lib/databases/wikistudy-database/schema";
import { verifyMediaWikiAccount } from "../create-account/helpers/account-flow-helpers";
import type { ReactivateResult } from "./classes-types";
import type { LeaseGuard } from "../lock-lease/classes-types";
import { assertLeaseTokenActiveInTx } from "../create-account/account-fetch";

export async function reactivateMediaWikiAccount(
  userId: string,
  lease: LeaseGuard,
): Promise<ReactivateResult> {
  const [existingAccount] = await db
    .select({
      mwUsername: mediawikiAccounts.mwUsername,
      mwPasswordEncrypted: mediawikiAccounts.mwPasswordEncrypted,
    })
    .from(mediawikiAccounts)
    .where(eq(mediawikiAccounts.userId, userId))
    .limit(1);

  const mwUsername = existingAccount?.mwUsername?.trim() ?? null;
  const mwPasswordEncrypted = existingAccount?.mwPasswordEncrypted ?? null;

  if (!mwUsername || !mwPasswordEncrypted) {
    return {
      ok: false,
      status: 404,
      error: "Nenhuma conta MediaWiki vinculada anteriormente foi encontrada.",
    };
  }

  const verification = await verifyMediaWikiAccount(
    mwUsername,
    mwPasswordEncrypted,
    {
      encrypted: true,
      signal: lease.signal,
    },
  );

  if (verification.ok === false) {
    return {
      ok: false,
      status: verification.status,
      error: verification.error,
    };
  }

  const role = await db.transaction(async (tx): Promise<UserRole> => {
    await assertLeaseTokenActiveInTx(tx, userId, lease);

    const [updated] = await tx
      .update(users)
      .set({ role: "colab" })
      .where(and(eq(users.id, userId), ne(users.role, "admin")))
      .returning({ role: users.role });

    if (updated) {
      return updated.role;
    }

    // Nenhuma linha atualizada: administradores mantêm o papel atual.
    const [current] = await tx
      .select({ role: users.role })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);

    return current?.role ?? "colab";
  });

  return {
    ok: true,
    role,
    mwUsername,
  };
}
