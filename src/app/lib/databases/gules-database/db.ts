import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

const gulesPool = new Pool({
  connectionString: process.env.GULES_DATABASE_URL!,
});

export const gulesDb = drizzle({ client: gulesPool });
