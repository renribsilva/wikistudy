import "server-only";

import { and, eq, ne } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { mediawikiAccounts, users } from "@/app/lib/database/schema";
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

  await db.transaction(async (tx) => {
    await assertLeaseTokenActiveInTx(tx, userId, lease);

    await tx
      .update(users)
      .set({ role: "colab" })
      .where(and(eq(users.id, userId), ne(users.role, "admin")));
  });

  return {
    ok: true,
    role: "colab",
    mwUsername,
  };
}
