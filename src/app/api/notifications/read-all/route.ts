import { and, eq, isNull, sql } from "drizzle-orm";

import { verifySession } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { notifications } from "@/app/lib/databases/wikistudy-database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH() {
  const { userId } = await verifySession();

  const updated = await db
    .update(notifications)
    .set({ readAt: sql`now()` })
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
    .returning({ id: notifications.id });

  return Response.json({
    success: true,
    updated: updated.length,
  });
}
