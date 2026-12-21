import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  out: "./src/app/lib/databases/gules-database/migrations",
  schema: "./src/app/lib/databases/gules-database/schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.GULES_DATABASE_URL!,
  },
});
