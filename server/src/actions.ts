// Actions for the Goal Setting System — Sandeep Swadia's five-horizon
// system (Year / Quarter / Month / Week / Day) as a personal tracker.
//
// One getState action feeds the whole client; each entity then has its own
// add / update / delete actions, and checkIn upserts one row per habit per
// local calendar day.

import { defineAction, z, type ActionsModule } from "@hatch/space-sdk";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "./schema";

const okResponse = z.object({ ok: z.literal(true) });

const goalShape = z.object({
  id: z.number(),
  title: z.string(),
  difficulty: z.enum(["easy", "hard", "impossible"]),
  why: z.string(),
  feeling: z.string(),
  funded: z.boolean(),
  status: z.enum(["active", "achieved", "paused", "dropped"]),
  notes: z.string(),
  created_at: z.string(),
});

const premortemShape = z.object({
  id: z.number(),
  quarter: z.string(),
  fear: z.string(),
  if_then: z.string(),
  goal_id: z.number().nullable(),
  created_at: z.string(),
});

const habitShape = z.object({
  id: z.number(),
  name: z.string(),
  full_version: z.string(),
  micro_version: z.string(),
  reward: z.string(),
  month_label: z.string(),
  goal_id: z.number().nullable(),
  status: z.enum(["active", "kept", "adjusted", "replaced", "archived"]),
  notes: z.string(),
  created_at: z.string(),
});

const checkinShape = z.object({
  id: z.number(),
  habit_id: z.number(),
  date: z.string(),
  status: z.enum(["full", "micro", "missed"]),
  note: z.string(),
  created_at: z.string(),
});

const reviewShape = z.object({
  id: z.number(),
  date: z.string(),
  committed: z.string(),
  missed_twice: z.string(),
  change_needed: z.string(),
  created_at: z.string(),
});

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD");

export const Actions = {
  getState: defineAction({
    description:
      "Returns everything the Goal Setting System shows: goal cards, premortem items, habits, daily check-ins, and weekly reviews.",
    request: z.object({}),
    response: z.object({
      goals: z.array(goalShape),
      premortem: z.array(premortemShape),
      habits: z.array(habitShape),
      checkins: z.array(checkinShape),
      reviews: z.array(reviewShape),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [goalRows, premortemRows, habitRows, checkinRows, reviewRows] =
        await Promise.all([
          db.select().from(schema.goals).orderBy(desc(schema.goals.id)),
          db
            .select()
            .from(schema.premortemItems)
            .orderBy(desc(schema.premortemItems.id)),
          db.select().from(schema.habits).orderBy(desc(schema.habits.id)),
          db
            .select()
            .from(schema.checkins)
            .orderBy(desc(schema.checkins.date), desc(schema.checkins.id)),
          db.select().from(schema.reviews).orderBy(desc(schema.reviews.id)),
        ]);
      return {
        goals: goalRows.map((r) => ({
          id: r.id,
          title: r.title,
          difficulty: r.difficulty,
          why: r.why,
          feeling: r.feeling,
          funded: r.funded,
          status: r.status,
          notes: r.notes,
          created_at: r.createdAt.toISOString(),
        })),
        premortem: premortemRows.map((r) => ({
          id: r.id,
          quarter: r.quarter,
          fear: r.fear,
          if_then: r.ifThen,
          goal_id: r.goalId,
          created_at: r.createdAt.toISOString(),
        })),
        habits: habitRows.map((r) => ({
          id: r.id,
          name: r.name,
          full_version: r.fullVersion,
          micro_version: r.microVersion,
          reward: r.reward,
          month_label: r.monthLabel,
          goal_id: r.goalId,
          status: r.status,
          notes: r.notes,
          created_at: r.createdAt.toISOString(),
        })),
        checkins: checkinRows.map((r) => ({
          id: r.id,
          habit_id: r.habitId,
          date: r.date,
          status: r.status,
          note: r.note,
          created_at: r.createdAt.toISOString(),
        })),
        reviews: reviewRows.map((r) => ({
          id: r.id,
          date: r.date,
          committed: r.committed,
          missed_twice: r.missedTwice,
          change_needed: r.changeNeeded,
          created_at: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  /* ---------------- Goals (Year) ---------------- */

  addGoal: defineAction({
    description:
      "Adds a goal card: what the user wants, its difficulty, why they want it, and the feeling they're after.",
    request: z.object({
      title: z.string().trim().min(1).max(200),
      difficulty: z.enum(["easy", "hard", "impossible"]).default("hard"),
      why: z.string().trim().max(1000).default(""),
      feeling: z.string().trim().max(500).default(""),
      funded: z.boolean().default(false),
      notes: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.goals)
        .values({
          title: args.title,
          difficulty: args.difficulty,
          why: args.why,
          feeling: args.feeling,
          funded: args.funded,
          notes: args.notes,
        })
        .returning({ id: schema.goals.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addGoal: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateGoal: defineAction({
    description:
      "Updates any field of a goal card, including funded (top-priority) and status.",
    request: z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(1).max(200).optional(),
      difficulty: z.enum(["easy", "hard", "impossible"]).optional(),
      why: z.string().trim().max(1000).optional(),
      feeling: z.string().trim().max(500).optional(),
      funded: z.boolean().optional(),
      status: z.enum(["active", "achieved", "paused", "dropped"]).optional(),
      notes: z.string().trim().max(2000).optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      await db.update(schema.goals).set(fields).where(eq(schema.goals.id, id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteGoal: defineAction({
    description: "Removes a goal card.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.goals).where(eq(schema.goals.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  /* ---------------- Premortem (Quarter) ---------------- */

  addPremortem: defineAction({
    description:
      "Adds a quarterly premortem item: a named fear and the if-then plan for it.",
    request: z.object({
      quarter: z.string().trim().max(60).default(""),
      fear: z.string().trim().min(1).max(500),
      ifThen: z.string().trim().max(500).default(""),
      goalId: z.number().int().positive().nullable().default(null),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.premortemItems)
        .values({
          quarter: args.quarter,
          fear: args.fear,
          ifThen: args.ifThen,
          goalId: args.goalId,
        })
        .returning({ id: schema.premortemItems.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addPremortem: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updatePremortem: defineAction({
    description: "Updates a premortem item's fear, if-then plan, or quarter.",
    request: z.object({
      id: z.number().int().positive(),
      quarter: z.string().trim().max(60).optional(),
      fear: z.string().trim().min(1).max(500).optional(),
      ifThen: z.string().trim().max(500).optional(),
      goalId: z.number().int().positive().nullable().optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const { id, ...rest } = args;
      const fields: Partial<{
        quarter: string;
        fear: string;
        ifThen: string;
        goalId: number | null;
      }> = { ...rest };
      await db
        .update(schema.premortemItems)
        .set(fields)
        .where(eq(schema.premortemItems.id, id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deletePremortem: defineAction({
    description: "Removes a premortem item.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.premortemItems)
        .where(eq(schema.premortemItems.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  /* ---------------- Habits (Month) ---------------- */

  addHabit: defineAction({
    description:
      "Adds a monthly habit with its full version, its micro (worst-day) version, and an optional reward.",
    request: z.object({
      name: z.string().trim().min(1).max(200),
      fullVersion: z.string().trim().max(500).default(""),
      microVersion: z.string().trim().max(500).default(""),
      reward: z.string().trim().max(300).default(""),
      monthLabel: z.string().trim().max(60).default(""),
      goalId: z.number().int().positive().nullable().default(null),
      notes: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.habits)
        .values({
          name: args.name,
          fullVersion: args.fullVersion,
          microVersion: args.microVersion,
          reward: args.reward,
          monthLabel: args.monthLabel,
          goalId: args.goalId,
          notes: args.notes,
        })
        .returning({ id: schema.habits.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addHabit: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateHabit: defineAction({
    description:
      "Updates a habit, including the end-of-month call: kept, adjusted, replaced, or archived.",
    request: z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(1).max(200).optional(),
      fullVersion: z.string().trim().max(500).optional(),
      microVersion: z.string().trim().max(500).optional(),
      reward: z.string().trim().max(300).optional(),
      monthLabel: z.string().trim().max(60).optional(),
      goalId: z.number().int().positive().nullable().optional(),
      status: z
        .enum(["active", "kept", "adjusted", "replaced", "archived"])
        .optional(),
      notes: z.string().trim().max(2000).optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const { id, ...rest } = args;
      const fields: Partial<{
        name: string;
        fullVersion: string;
        microVersion: string;
        reward: string;
        monthLabel: string;
        goalId: number | null;
        status: "active" | "kept" | "adjusted" | "replaced" | "archived";
        notes: string;
      }> = { ...rest };
      await db.update(schema.habits).set(fields).where(eq(schema.habits.id, id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteHabit: defineAction({
    description: "Removes a habit and all of its check-ins.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.checkins)
        .where(eq(schema.checkins.habitId, args.id));
      await db.delete(schema.habits).where(eq(schema.habits.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  /* ---------------- Check-ins (Day) ---------------- */

  checkIn: defineAction({
    description:
      "Records (or changes) one day's check-in for a habit: full version, micro version, or missed. One row per habit per day.",
    request: z.object({
      habitId: z.number().int().positive(),
      date: dateString,
      status: z.enum(["full", "micro", "missed"]),
      note: z.string().trim().max(500).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.checkins)
        .where(
          and(
            eq(schema.checkins.habitId, args.habitId),
            eq(schema.checkins.date, args.date),
          ),
        )
        .limit(1);
      const row = existing[0];
      if (row) {
        await db
          .update(schema.checkins)
          .set({ status: args.status, note: args.note })
          .where(eq(schema.checkins.id, row.id));
        ctx.invalidateQueries();
        return { id: row.id };
      }
      const result = await db
        .insert(schema.checkins)
        .values({
          habitId: args.habitId,
          date: args.date,
          status: args.status,
          note: args.note,
        })
        .returning({ id: schema.checkins.id });
      const inserted = result[0];
      if (!inserted) throw new Error("checkIn: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  clearCheckIn: defineAction({
    description: "Removes one day's check-in for a habit.",
    request: z.object({
      habitId: z.number().int().positive(),
      date: dateString,
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.checkins)
        .where(
          and(
            eq(schema.checkins.habitId, args.habitId),
            eq(schema.checkins.date, args.date),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  /* ---------------- Reviews (Week) ---------------- */

  addReview: defineAction({
    description:
      "Saves a weekly (Sunday) review answering the three questions: what I committed to, what I missed twice, what needs to change.",
    request: z.object({
      date: dateString,
      committed: z.string().trim().max(2000).default(""),
      missedTwice: z.string().trim().max(2000).default(""),
      changeNeeded: z.string().trim().max(2000).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const result = await db
        .insert(schema.reviews)
        .values({
          date: args.date,
          committed: args.committed,
          missedTwice: args.missedTwice,
          changeNeeded: args.changeNeeded,
        })
        .returning({ id: schema.reviews.id });
      const inserted = result[0];
      if (!inserted) throw new Error("addReview: insert returned no rows");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  updateReview: defineAction({
    description: "Updates a saved weekly review.",
    request: z.object({
      id: z.number().int().positive(),
      committed: z.string().trim().max(2000).optional(),
      missedTwice: z.string().trim().max(2000).optional(),
      changeNeeded: z.string().trim().max(2000).optional(),
    }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      const { id, ...fields } = args;
      await db
        .update(schema.reviews)
        .set(fields)
        .where(eq(schema.reviews.id, id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),

  deleteReview: defineAction({
    description: "Removes a weekly review.",
    request: z.object({ id: z.number().int().positive() }),
    response: okResponse,
    handler: async (ctx, args): Promise<z.infer<typeof okResponse>> => {
      const db = ctx.db<typeof schema>();
      await db.delete(schema.reviews).where(eq(schema.reviews.id, args.id));
      ctx.invalidateQueries();
      return { ok: true as const };
    },
  }),
} satisfies ActionsModule;
