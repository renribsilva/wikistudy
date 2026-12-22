import {
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const wiktionaryHiddenSections = pgTable(
  "wiktionary_hidden_sections",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    normalizedName: text("normalized_name").notNull(),
    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("wiktionary_hidden_sections_normalized_name_unique").on(
      table.normalizedName,
    ),
  ],
);
