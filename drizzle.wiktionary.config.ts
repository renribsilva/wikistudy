import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./src/app/lib/databases/wiktionary-database/migrations",
  schema: "./src/app/lib/databases/wiktionary-database/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.WIKTIONARY_DATABASE_URL!,
  },
});
