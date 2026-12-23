import { and, eq } from "drizzle-orm";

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

export async function DELETE(_request: Request, { params }: RouteContext) {
  const { userId } = await verifySession();
  const { id } = await params;

  const [notification] = await db
    .delete(notifications)
    .where(and(eq(notifications.id, id), eq(notifications.userId, userId)))
    .returning({ id: notifications.id });

  return Response.json({
    success: true,
    deleted: Boolean(notification),
  });
}
