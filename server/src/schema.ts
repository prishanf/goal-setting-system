// Drizzle schema for the Goal Setting System.
//
// Tables map to Sandeep Swadia's five-horizon system:
//   goals          — YEAR: goal cards (what / difficulty / why / feeling),
//                    only the top 3–5 are "funded" (active priorities)
//   premortemItems — QUARTER: named fears, each with an if-then plan
//   habits         — MONTH: one 30-day habit with a full and a micro version
//   checkins       — DAY: one row per habit per local calendar day
//   reviews        — WEEK: Sunday reviews (committed / missed twice / change)

import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const goals = sqliteTable("goals", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  difficulty: text("difficulty", {
    enum: ["easy", "hard", "impossible"],
  })
    .notNull()
    .default("hard"),
  why: text("why").notNull().default(""),
  feeling: text("feeling").notNull().default(""),
  funded: integer("funded", { mode: "boolean" }).notNull().default(false),
  status: text("status", {
    enum: ["active", "achieved", "paused", "dropped"],
  })
    .notNull()
    .default("active"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const premortemItems = sqliteTable("premortem_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  quarter: text("quarter").notNull().default(""),
  fear: text("fear").notNull(),
  ifThen: text("if_then").notNull().default(""),
  goalId: integer("goal_id"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const habits = sqliteTable("habits", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  fullVersion: text("full_version").notNull().default(""),
  microVersion: text("micro_version").notNull().default(""),
  reward: text("reward").notNull().default(""),
  monthLabel: text("month_label").notNull().default(""),
  goalId: integer("goal_id"),
  status: text("status", {
    enum: ["active", "kept", "adjusted", "replaced", "archived"],
  })
    .notNull()
    .default("active"),
  notes: text("notes").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const checkins = sqliteTable("checkins", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  habitId: integer("habit_id").notNull(),
  // Local calendar day, YYYY-MM-DD, chosen in the client.
  date: text("date").notNull(),
  status: text("status", {
    enum: ["full", "micro", "missed"],
  }).notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const reviews = sqliteTable("reviews", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  // Local calendar day the review was written, YYYY-MM-DD.
  date: text("date").notNull(),
  committed: text("committed").notNull().default(""),
  missedTwice: text("missed_twice").notNull().default(""),
  changeNeeded: text("change_needed").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
