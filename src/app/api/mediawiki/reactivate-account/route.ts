import { NextResponse } from "next/server";
import { getUser, verifySession } from "@/app/lib/authorization/dal";
import { reactivateMediaWikiAccount } from "@/app/lib/mediawiki/manage-account/account-reactivation";
import { updateSession } from "@/app/lib/session/session-cryto";
import { isRedirectError } from "next/dist/client/components/redirect-error";

export async function POST() {
  try {
    const { userId } = await verifySession();

    // Exige e-mail confirmado antes de liberar a edição na wiki.
    const currentUser = await getUser();
    if (!currentUser.emailVerified) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_NOT_VERIFIED",
          error:
            "Confirme seu e-mail antes de se tornar colaborador. Use o link que enviamos ou peça um novo nesta página.",
        },
        { status: 403 },
      );
    }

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
