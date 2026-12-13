import { NextRequest, NextResponse } from "next/server";
import { verifySession } from "@/app/lib/authorization/dal";
import { disconnectMediaWikiAccount } from "@/app/lib/mediawiki/manage-account/account-disconnection";
import { updateSession } from "@/app/lib/session/session-cryto";
import { validateRequestOrigin } from "../create-account/helpers";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";
import { isRedirectError } from "next/dist/client/components/redirect-error";

// Limite de execução da função na Vercel. O fluxo faz várias chamadas ao
// MediaWiki em sequência; sem isto, vale o padrão do plano.
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const originError = validateRequestOrigin(req);
    if (originError) return originError;

    const { userId } = await verifySession();

    const limit = await checkRateLimit({
      action: "unlink",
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

    const result = await disconnectMediaWikiAccount(userId);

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
      message: "Conta MediaWiki desvinculada com sucesso.",
    });
  } catch (err) {
    if (isRedirectError(err)) {
      throw err;
    }

    console.error("[POST /api/mediawiki/unlink-account]", err);

    return NextResponse.json(
      {
        ok: false,
        error: "Erro interno ao desvincular a conta MediaWiki.",
      },
      { status: 500 },
    );
  }
}
