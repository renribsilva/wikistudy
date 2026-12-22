import {
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const exceptionLogs = pgTable(
  "exception_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    errorName: text("error_name"),
    message: text("message").notNull(),
    stack: text("stack"),

    source: text("source").notNull(),
    input: text("input"),

    metadata: jsonb("metadata"),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("exception_logs_created_at_idx").on(table.createdAt),
    index("exception_logs_source_idx").on(table.source),
  ],
);

export const reviewVerb = pgTable(
  "review_verb",
  {
    id: uuid("id").defaultRandom().primaryKey(),

    verb: text("verb").notNull(),

    createdAt: timestamp("created_at", {
      withTimezone: true,
    })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("review_verb_created_at_idx").on(table.createdAt)],
);
