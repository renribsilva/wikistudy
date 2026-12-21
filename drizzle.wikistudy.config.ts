import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./src/app/lib/databases/wikistudy-database/migrations",
  schema: "./src/app/lib/databases/wikistudy-database/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.WIKISTUDY_DATABASE_URL!,
  },
});
