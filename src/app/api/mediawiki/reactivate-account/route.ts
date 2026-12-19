import { NextRequest, NextResponse } from "next/server";
import { getUser, verifySession } from "@/app/lib/authorization/dal";
import { reactivateMediaWikiAccount } from "@/app/lib/mediawiki/manage-account/account-reactivation";
import { updateSession } from "@/app/lib/session/session-cryto";
import { validateRequestOrigin } from "@/app/lib/security/request-origin";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { isRedirectError } from "next/dist/client/components/redirect-error";

import { withAccountLease } from "@/app/lib/mediawiki/lock-lease/with-account";
import {
  DistributedLockLostError,
  LockNotAcquiredError,
} from "@/app/lib/mediawiki/lock-lease/classes-types";
import { postgresClock } from "@/app/lib/mediawiki/create-account/account-fetch";

// Limite de execução da função na Vercel. O fluxo faz várias chamadas ao
// MediaWiki em sequência; sem isto, vale o padrão do plano.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const originError = validateRequestOrigin(req);
    if (originError) return originError;

    const { userId } = await verifySession();

    const limit = await checkRateLimit({
      action: "reactivate",
      scope: "user",
      identifier: userId,
      max: 10,
      windowSeconds: 60 * 60,
    });
    if (!limit.allowed) {
      return NextResponse.json(
        {
          ok: false,
          code: "TOO_MANY_ATTEMPTS",
          error: `Muitas tentativas. Tente novamente em ${formatRetryAfter(limit.retryAfterSeconds)}.`,
        },
        { status: 429 },
      );
    }

    const canSkipEmailVerification =
      process.env.NODE_ENV === "development" &&
      process.env.SKIP_MEDIAWIKI_EMAIL_VERIFICATION === "true";

    // Exige e-mail confirmado antes de liberar a edição na plataforma.
    const currentUser = await getUser();
    if (!currentUser.emailVerified && !canSkipEmailVerification) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_NOT_VERIFIED",
          error:
            "Confirme seu e-mail antes de se tornar colaborador. Peça o link de confirmação nesta página.",
        },
        { status: 403 },
      );
    }

    const result = await withAccountLease(
      userId,
      (lease) => reactivateMediaWikiAccount(userId, lease),
      postgresClock,
    );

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

    if (err instanceof LockNotAcquiredError) {
      return NextResponse.json(
        {
          ok: false,
          code: "ACCOUNT_CREATION_IN_PROGRESS",
          error:
            "Outra operação está sendo realizada nesta conta. Tente novamente.",
        },
        { status: 409 },
      );
    }

    if (err instanceof DistributedLockLostError) {
      return NextResponse.json(
        {
          ok: false,
          code: "ACCOUNT_OPERATION_INTERRUPTED",
          error: "A operação foi interrompida. Tente novamente.",
        },
        { status: 409 },
      );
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
