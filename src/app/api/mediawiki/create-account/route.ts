import { NextRequest, NextResponse } from "next/server";
import { getUser, verifySession } from "@/app/lib/authorization/dal";
import { createMediaWikiAccountForUser } from "@/app/lib/mediawiki/create-account/account-flow";
import { LockNotAcquiredError } from "@/app/lib/mediawiki/lock-lease/classes-types";
import { postgresClock } from "@/app/lib/mediawiki/create-account/account-fetch";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { withAccountLease } from "@/app/lib/mediawiki/lock-lease/with-account";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { validateRequestOrigin } from "@/app/lib/security/request-origin";

// Limite de execução da função na Vercel. O fluxo faz várias chamadas ao
// MediaWiki em sequência; sem isto, vale o padrão do plano.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const originError = validateRequestOrigin(req);

    if (originError) return originError;

    // Se não houver sessão válida, verifySession()
    // já redireciona para /login ou / conforme sua DAL
    const { userId } = await verifySession();

    // Exige e-mail confirmado antes de liberar a edição
    const currentUser = await getUser();

    const skipEmailVerification =
      process.env.NODE_ENV === "development" &&
      process.env.SKIP_MEDIAWIKI_EMAIL_VERIFICATION === "true";

    if (!currentUser.emailVerified && !skipEmailVerification) {
      return NextResponse.json(
        {
          ok: false,
          code: "EMAIL_NOT_VERIFIED",
          error:
            "Confirme seu e-mail antes de se tornar um editor no WikiStudy. Peça o link de confirmação nesta página.",
        },
        { status: 403 },
      );
    }

    const limit = await checkRateLimit({
      action: "wiki-create",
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
          error: `Limite de tentativas atingido. Tente novamente em ${formatRetryAfter(limit.retryAfterSeconds)}.`,
        },
        { status: 429 },
      );
    }

    const result = await withAccountLease(
      userId,
      (lease) => createMediaWikiAccountForUser(userId, lease),
      postgresClock,
    );

    return NextResponse.json(result.body, { status: result.status });
  } catch (err) {
    if (isRedirectError(err)) {
      return NextResponse.json(
        {
          ok: false,
          code: "UNAUTHENTICATED",
          error: "Sua sessão expirou ou é inválida. Faça login novamente.",
        },
        { status: 401 },
      );
    }

    if (err instanceof LockNotAcquiredError) {
      return NextResponse.json(
        {
          ok: false,
          code: "ACCOUNT_CREATION_IN_PROGRESS",
          error:
            "Já existe uma operação de criação de conta em andamento para este usuário.",
        },
        { status: 409 },
      );
    }

    console.error("[POST /api/mediawiki/create-account]", err);

    return NextResponse.json(
      {
        ok: false,
        code: "INTERNAL_SERVER_ERROR",
        error: "Erro interno ao processar a conta na MediaWiki.",
      },
      { status: 500 },
    );
  }
}
