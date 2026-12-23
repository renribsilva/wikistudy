import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";

import { gulesDb } from "@/app/lib/databases/gules-database/db";
import { reviewVerb } from "@/app/lib/databases/gules-database/schema";

import { db } from "@/app/lib/databases/wikistudy-database/db";
import { users } from "@/app/lib/databases/wikistudy-database/schema";

import { getClientIp } from "@/app/lib/rate-limit/client-ip";
import { checkRateLimit } from "@/app/lib/rate-limit/rate-limit";
import { formatRetryAfter } from "@/app/lib/rate-limit/format-retry-after";
import { createNotificationForUsers } from "@/app/lib/notifications/notifications-persistence";

export async function POST(request: NextRequest) {
  try {
    const ip = await getClientIp();

    const rateLimit = await checkRateLimit({
      action: "gules-review-verb",
      scope: "ip",
      identifier: ip,
      max: 5,
      windowSeconds: 60,
    });

    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: `Limite de solicitações atingido. Tente novamente em ${formatRetryAfter(rateLimit.retryAfterSeconds)}.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(rateLimit.retryAfterSeconds),
          },
        },
      );
    }

    const body: unknown = await request.json();

    if (
      typeof body !== "object" ||
      body === null ||
      !("verb" in body) ||
      typeof body.verb !== "string"
    ) {
      return NextResponse.json({ error: "Verbo inválido." }, { status: 400 });
    }

    const verb = body.verb.trim().toLowerCase();

    if (!verb || verb.length > 100) {
      return NextResponse.json({ error: "Verbo inválido." }, { status: 400 });
    }

    await gulesDb.insert(reviewVerb).values({ verb });

    const admins = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, "admin"));

    await createNotificationForUsers({
      userIds: admins.map((admin) => admin.id),
      type: "gules_review",
      title: "Gules: Nova revisão solicitada",
      message: `Foi solicitada uma revisão para o verbo "${verb}".`,
    });

    return NextResponse.json(
      { message: "Conjugação sinalizada para revisão." },
      { status: 201 },
    );
  } catch (error) {
    console.error("Failed to register verb review", error);

    return NextResponse.json(
      { error: "Não foi possível registrar a sinalização." },
      { status: 500 },
    );
  }
}
