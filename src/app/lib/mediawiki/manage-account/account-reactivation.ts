import "server-only";

import { and, eq, ne } from "drizzle-orm";
import { db } from "@/app/lib/database/db";
import { mediawikiAccounts, users } from "@/app/lib/database/schema";
import { verifyExistingMediaWikiAccount } from "../create-account/helpers/account-flow-helpers";

type ReactivateResult =
  | { ok: true; role: "colab"; mwUsername: string }
  | { ok: false; status: number; error: string };

export async function reactivateMediaWikiAccount(
  userId: string,
  signal?: AbortSignal,
): Promise<ReactivateResult> {
  const existingAccount = await db.query.mediawikiAccounts.findFirst({
    where: eq(mediawikiAccounts.userId, userId),
    columns: {
      mwUsername: true,
      mwPasswordEncrypted: true,
    },
  });

  const mwUsername = existingAccount?.mwUsername?.trim() ?? null;
  const mwPasswordEncrypted = existingAccount?.mwPasswordEncrypted ?? null;

  if (!mwUsername || !mwPasswordEncrypted) {
    return {
      ok: false,
      status: 404,
      error: "Nenhuma conta MediaWiki vinculada anteriormente foi encontrada.",
    };
  }

  const verification = await verifyExistingMediaWikiAccount(
    mwUsername,
    mwPasswordEncrypted,
    signal,
  );

  if (verification.ok === false) {
    return {
      ok: false,
      status: verification.status,
      error: verification.error,
    };
  }

  await db
    .update(users)
    .set({ role: "colab" })
    .where(and(eq(users.id, userId), ne(users.role, "admin")));

  return {
    ok: true,
    role: "colab",
    mwUsername,
  };
}
