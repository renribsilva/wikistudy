import { NextResponse } from "next/server";
import { db } from "@/app/lib/database/db";
import { sql } from "drizzle-orm";

export async function GET() {
  const result = await db.execute(
    sql`SELECT (EXTRACT(EPOCH FROM clock_timestamp()) * 1000)::bigint AS now_ms`,
  );

  console.dir(result, { depth: 5 });

  return NextResponse.json({
    result: String(
      JSON.stringify(result, (_, value) =>
        typeof value === "bigint" ? value.toString() : value,
      ),
    ),
    isArray: Array.isArray(result),
    rows: (result as { rows?: unknown }).rows ?? null,
  });
}
