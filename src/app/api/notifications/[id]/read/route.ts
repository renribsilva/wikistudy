import { and, eq, isNull, isNotNull, sql } from "drizzle-orm";

import { verifySession } from "@/app/lib/authorization/dal";
import { db } from "@/app/lib/databases/wikistudy-database/db";
import { notifications } from "@/app/lib/databases/wikistudy-database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const { userId } = await verifySession();
  const { id } = await params;

  const body: unknown = await request.json().catch(() => null);

  if (
    !body ||
    typeof body !== "object" ||
    typeof (body as { read?: unknown }).read !== "boolean"
  ) {
    return Response.json(
      { success: false, error: "INVALID_REQUEST" },
      { status: 400 },
    );
  }

  const read = (body as { read: boolean }).read;

  const [notification] = await db
    .update(notifications)
    .set({
      readAt: read ? sql`now()` : null,
    })
    .where(
      and(
        eq(notifications.id, id),
        eq(notifications.userId, userId),
        read ? isNull(notifications.readAt) : isNotNull(notifications.readAt),
      ),
    )
    .returning({
      id: notifications.id,
      readAt: notifications.readAt,
    });

  return Response.json({
    success: true,
    updated: Boolean(notification),
    notification: notification ?? null,
  });
}
