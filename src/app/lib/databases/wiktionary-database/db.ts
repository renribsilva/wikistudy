import "server-only";
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";

const wiktionaryPool = new Pool({
  connectionString: process.env.WIKTIONARY_DATABASE_URL!,
});

export const wiktionaryDb = drizzle({ client: wiktionaryPool });
