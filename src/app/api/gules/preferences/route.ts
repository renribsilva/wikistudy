import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { gulesPreferences } from "@/app/lib/databases/wikistudy-database/schema";
import { getSessionState } from "@/app/lib/authorization/dal";
import { getClientIp } from "@/app/lib/rate-limit/client-ip";
import {
  checkRateLimit,
  formatRetryAfter,
} from "@/app/lib/rate-limit/rate-limit";

const GULES_PRONOUNS = ["ela", "elu", "ele"] as const;

export async function PATCH(request: NextRequest) {
  try {
    const ip = await getClientIp();

    const rateLimit = await checkRateLimit({
      action: "gules-preferences",
      scope: "ip",
      identifier: ip,
      max: 5,
      windowSeconds: 60,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: `Limite de requisições atingido. Tente novamente em ${formatRetryAfter(rateLimit.retryAfterSeconds)}.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }

    const session = await getSessionState();

    if (session.status !== "valid") {
      return NextResponse.json(
        { error: "Autenticação necessária." },
        { status: 401 },
      );
    }

    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("pronoun" in body) ||
      typeof body.pronoun !== "string" ||
      !(GULES_PRONOUNS as readonly string[]).includes(body.pronoun)
    ) {
      return NextResponse.json({ error: "Pronome inválido." }, { status: 400 });
    }

    const pronoun = body.pronoun as (typeof GULES_PRONOUNS)[number];

    const [preference] = await db
      .insert(gulesPreferences)
      .values({
        userId: session.user.id,
        pronoun,
      })
      .onConflictDoUpdate({
        target: gulesPreferences.userId,
        set: {
          pronoun,
          updatedAt: sql`now()`,
        },
      })
      .returning({
        pronoun: gulesPreferences.pronoun,
      });

    return NextResponse.json(preference);
  } catch (error) {
    console.error("Failed to update Gules preferences", error);

    return NextResponse.json(
      { error: "Não foi possível atualizar a preferência." },
      { status: 500 },
    );
  }
}
