"use server";

import * as z from "zod";

import { getSessionState } from "@/app/lib/authorization/dal";
import { checkRateLimit } from "@/app/lib/rate-limit/rate-limit";
import { gulesDb } from "@/app/lib/databases/gules-database/db";
import { exceptionLogs } from "@/app/lib/databases/gules-database/schema";
import { headers } from "next/headers";

const LogExceptionSchema = z.object({
  errorName: z.string().max(200).nullable(),
  message: z.string().min(1).max(5000),
  stack: z.string().max(20000).nullable(),
  source: z.string().min(1).max(200),
  input: z.string().max(1000).nullable(),
});

type LogExceptionInput = z.infer<typeof LogExceptionSchema>;

export async function logGulesException(
  input: LogExceptionInput,
): Promise<boolean> {
  try {
    const session = await getSessionState();

    if (session.status !== "valid") {
      return false;
    }

    const userId = session.user.id;

    const rateLimit = await checkRateLimit({
      action: "gules-exception-log",
      scope: "user",
      identifier: String(userId),
      max: 30,
      windowSeconds: 15 * 60,
    });

    if (!rateLimit.allowed) {
      return false;
    }

    const validated = LogExceptionSchema.safeParse(input);

    if (!validated.success) {
      return false;
    }

    const requestHeaders = await headers();

    const metadata = {
      environment: process.env.NODE_ENV,
      runtime: "nodejs",
      userAgent: requestHeaders.get("user-agent"),
    };

    await gulesDb.insert(exceptionLogs).values({
      ...validated.data,
      metadata,
    });

    return true;
  } catch (error) {
    console.error("[Gules] Falha ao registrar exceção:", error);
    return false;
  }
}
