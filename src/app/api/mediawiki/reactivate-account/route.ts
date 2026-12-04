import { NextResponse } from "next/server";
import { verifySession } from "@/app/lib/authorization/dal";
import { reactivateMediaWikiAccount } from "@/app/lib/mediawiki/manage-account/account-reactivation";
import { updateSession } from "@/app/lib/session/session-cryto";
import { isRedirectError } from "next/dist/client/components/redirect-error";

export async function POST() {
  try {
    const { userId } = await verifySession();

    const result = await reactivateMediaWikiAccount(userId);

    if (result.ok === false) {
      return NextResponse.json(
        {
          ok: false,
          error: result.error,
        },
        { status: result.status },
      );
    }

    await updateSession(result.role);

    return NextResponse.json({
      ok: true,
      role: result.role,
      mwUsername: result.mwUsername,
      message: "Conta MediaWiki reativada com sucesso.",
    });
  } catch (err) {
    if (isRedirectError(err)) {
      throw err;
    }

    console.error("[POST /api/mediawiki/reactivate-account]", err);

    return NextResponse.json(
      {
        ok: false,
        error: "Erro interno ao reativar a conta MediaWiki.",
      },
      { status: 500 },
    );
  }
}
