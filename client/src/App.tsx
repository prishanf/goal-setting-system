import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
BookOpenText,
CalendarCheck,
CircleCheck,
Flame,
ListChecks,
NotebookPen,
Target,
TriangleAlert,
Undo2,
type LucideIcon,
} from "lucide-react";
import { SafeAreaTopScrim } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

type State = ApiResponse<typeof api, "getState">;
type Goal = State["goals"][number];
type Premortem = State["premortem"][number];
type Habit = State["habits"][number];
type Checkin = State["checkins"][number];
type Review = State["reviews"][number];
type CheckinStatus = Checkin["status"];
type Difficulty = Goal["difficulty"];
type GoalStatus = Goal["status"];
type HabitStatus = Habit["status"];

const VIDEO_URL = "https://youtu.be/pHnTFbcfPTg?si=iNPuiSbGmbL7Paz7";

/* ---------------- dates ---------------- */

function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function shiftKey(key: string, days: number): string {
  const d = new Date(`${key}T00:00:00`);
  d.setDate(d.getDate() + days);
  return dayKey(d);
}

function prettyDay(key: string): string {
  return new Date(`${key}T00:00:00`).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function currentQuarterLabel(): string {
  const now = new Date();
  return `Q${Math.floor(now.getMonth() / 3) + 1} ${now.getFullYear()}`;
}

function currentMonthLabel(): string {
  return new Date().toLocaleDateString(undefined, {
    month: "long",
    year: "numeric",
  });
}

/* ---------------- habit math ---------------- */

type DayMap = Map<string, CheckinStatus>;

function mapFor(checkins: Checkin[], habitId: number): DayMap {
  const m: DayMap = new Map();
  for (const c of checkins) if (c.habit_id === habitId) m.set(c.date, c.status);
  return m;
}

function isDone(s: CheckinStatus | undefined): boolean {
  return s === "full" || s === "micro";
}

/** Consecutive done days ending today (or yesterday, if today isn't logged yet). */
function streakOf(map: DayMap, today: string): number {
  let cursor = isDone(map.get(today)) ? today : shiftKey(today, -1);
  let n = 0;
  while (isDone(map.get(cursor))) {
    n++;
    cursor = shiftKey(cursor, -1);
  }
  return n;
}

/** Consecutive missed days at the head of the log — the Never Miss Twice alarm. */
function missedRunOf(map: DayMap, today: string): number {
  let cursor = map.has(today) ? today : shiftKey(today, -1);
  let n = 0;
  while (map.get(cursor) === "missed") {
    n++;
    cursor = shiftKey(cursor, -1);
  }
  return n;
}

/* ---------------- shared bits ---------------- */

const inputCls =
  "mt-1 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm";
const textareaCls = inputCls;

const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: "Easy",
  hard: "Hard",
  impossible: "Impossible",
};

const GOAL_STATUS_LABEL: Record<GoalStatus, string> = {
  active: "Active",
  achieved: "Achieved",
  paused: "Paused",
  dropped: "Dropped",
};

const HABIT_STATUS_LABEL: Record<HabitStatus, string> = {
  active: "This month's habit",
  kept: "Kept",
  adjusted: "Adjusted",
  replaced: "Replaced",
  archived: "Archived",
};

function DeleteButton({
  onDelete,
  pending,
  label,
}: {
  onDelete: () => void;
  pending: boolean;
  label: string;
}) {
  const [confirm, setConfirm] = useState(false);
  if (!confirm) {
    return (
      <button
        type="button"
        onClick={() => setConfirm(true)}
        className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--dim)]"
      >
        Delete
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pending}
        onClick={onDelete}
        aria-label={label}
        className="rounded-full bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
      >
        {pending ? "Deleting…" : "Tap again to delete"}
      </button>
      <button
        type="button"
        onClick={() => setConfirm(false)}
        className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
      >
        Keep
      </button>
    </span>
  );
}

function errText(e: unknown, fallback: string): string {
  return e instanceof Error ? e.message : fallback;
}

/* ---------------- app shell ---------------- */

type TabId = "today" | "goals" | "plan" | "review" | "guide";

const TABS: Array<{ id: TabId; label: string; icon: LucideIcon }> = [
  { id: "today", label: "Today", icon: CalendarCheck },
  { id: "goals", label: "Goals", icon: Target },
  { id: "plan", label: "Plan", icon: ListChecks },
  { id: "review", label: "Review", icon: NotebookPen },
  { id: "guide", label: "Guide", icon: BookOpenText },
];

export function App() {
  const [tab, setTab] = useState<TabId>("today");
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });

  const goals = state.data?.goals ?? [];
  const premortem = state.data?.premortem ?? [];
  const habits = state.data?.habits ?? [];
  const checkins = state.data?.checkins ?? [];
  const reviews = state.data?.reviews ?? [];

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const switchTab = (next: TabId) => {
    setTab(next);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] md:pb-36">
        {state.isPending ? (
          <p className="py-16 text-center text-sm text-[var(--dim)]">
            Loading your goal system…
          </p>
        ) : state.error ? (
          <div className="py-16 text-center">
            <p className="text-sm text-[var(--dim)]">
              Something went wrong loading your goals.
            </p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="mt-4 rounded-full bg-[var(--accent)] px-5 py-2 text-sm font-medium text-white"
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            <div hidden={tab !== "today"}>
              <TodayTab
                goals={goals}
                habits={habits}
                checkins={checkins}
                onChanged={invalidate}
                goPlan={() => switchTab("plan")}
                goGoals={() => switchTab("goals")}
              />
            </div>
            <div hidden={tab !== "goals"}>
              <GoalsTab goals={goals} onChanged={invalidate} />
            </div>
            <div hidden={tab !== "plan"}>
              <PlanTab
                goals={goals}
                premortem={premortem}
                habits={habits}
                onChanged={invalidate}
              />
            </div>
            <div hidden={tab !== "review"}>
              <ReviewTab
                habits={habits}
                checkins={checkins}
                reviews={reviews}
                onChanged={invalidate}
              />
            </div>
            <div hidden={tab !== "guide"}>
              <GuideTab />
            </div>
          </>
        )}
      </main>
      {!state.isPending && !state.error && (
        <TabBar
          tab={tab}
          onSwitch={switchTab}
          counts={{
            goals: goals.filter((g) => g.status === "active").length,
            plan: premortem.length + habits.filter((h) => h.status === "active").length,
            review: reviews.length,
          }}
        />
      )}
    </div>
  );
}

function TabBar({
  tab,
  onSwitch,
  counts,
}: {
  tab: TabId;
  onSwitch: (tab: TabId) => void;
  counts: Partial<Record<TabId, number>>;
}) {
  return (
    <nav
      aria-label="App sections"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] shadow-[0_-6px_24px_rgba(28,25,23,0.08)] md:inset-x-auto md:bottom-6 md:left-1/2 md:-translate-x-1/2 md:rounded-full md:border md:pb-0 md:shadow-[0_10px_36px_rgba(28,25,23,0.16)]"
    >
      <div className="mx-auto flex w-full max-w-3xl items-stretch md:w-auto md:gap-1 md:p-1.5">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          const count = counts[id];
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSwitch(id)}
              aria-current={active ? "page" : undefined}
              aria-label={
                count !== undefined && count > 0 ? `${label}, ${count} saved` : label
              }
              className={`flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] leading-tight tracking-tight transition-colors md:flex-none md:flex-row md:gap-2 md:rounded-full md:px-4 md:py-2.5 md:text-sm md:tracking-normal ${
                active
                  ? "font-semibold text-[var(--accent)] md:bg-[var(--accent-soft)]"
                  : "font-medium text-[var(--dim)]"
              }`}
            >
              <span
                className={`relative rounded-full px-4 py-1 md:bg-transparent md:p-0 ${
                  active ? "bg-[var(--accent-soft)]" : ""
                }`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} aria-hidden />
                {count !== undefined && count > 0 && (
                  <span
                    aria-hidden
                    className="absolute -right-0.5 -top-1.5 min-w-4 rounded-full bg-[var(--surface-alt)] px-1 text-center text-[10px] font-semibold leading-4 text-[var(--dim)] md:hidden"
                  >
                    {count}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

/* ---------------- Today (Day horizon) ---------------- */

function TodayTab({
  goals,
  habits,
  checkins,
  onChanged,
  goPlan,
  goGoals,
}: {
  goals: Goal[];
  habits: Habit[];
  checkins: Checkin[];
  onChanged: () => void;
  goPlan: () => void;
  goGoals: () => void;
}) {
  const today = dayKey(new Date());
  const activeHabits = habits.filter((h) => h.status === "active");
  const fundedGoals = goals.filter((g) => g.funded && g.status === "active");

  const alerts = useMemo(() => {
    return activeHabits
      .map((h) => ({ habit: h, run: missedRunOf(mapFor(checkins, h.id), today) }))
      .filter((a) => a.run >= 2);
  }, [activeHabits, checkins, today]);

  const bestStreak = useMemo(() => {
    let best = 0;
    for (const h of activeHabits) {
      best = Math.max(best, streakOf(mapFor(checkins, h.id), today));
    }
    return best;
  }, [activeHabits, checkins, today]);

  return (
    <section aria-label="Today" className="pt-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
        {new Date().toLocaleDateString(undefined, {
          weekday: "long",
          month: "long",
          day: "numeric",
        })}
      </p>
      <h1 className="font-display mt-2 text-4xl font-semibold leading-tight">
        Shrink it. Don't skip it.
      </h1>
      <p className="mt-2 max-w-prose text-base leading-relaxed text-[var(--dim)]">
        On a good day, do the full version. On your worst day, do the micro
        version you defined in advance — a miss only counts against you if it
        happens twice.
      </p>

      {alerts.length > 0 && (
        <div
          role="alert"
          className="mt-5 flex gap-3 rounded-[var(--radius)] border border-red-300 bg-red-50 px-4 py-3 dark:border-red-900 dark:bg-red-950/40"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" aria-hidden />
          <div className="text-sm leading-relaxed">
            <p className="font-semibold text-red-800 dark:text-red-300">
              Never miss twice
            </p>
            {alerts.map(({ habit, run }) => (
              <p key={habit.id} className="text-red-800 dark:text-red-300">
                “{habit.name}” has been missed {run} days in a row. A habit
                doesn't die on the day you miss — it dies the day after. Do the
                micro version today, however small.
              </p>
            ))}
          </div>
        </div>
      )}

      {activeHabits.length === 0 ? (
        <div className="mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-5 py-8 text-center">
          <p className="font-display text-xl font-semibold">No habit for this month yet</p>
          <p className="mx-auto mt-1 max-w-prose text-sm text-[var(--dim)]">
            The monthly step of the system: pick one habit that attacks the
            biggest problem from your quarterly premortem, and practise it for
            30 days. Set it up under Plan.
          </p>
          <button
            type="button"
            onClick={goPlan}
            className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white"
          >
            Set this month's habit
          </button>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {activeHabits.map((h) => (
            <HabitTodayCard
              key={h.id}
              habit={h}
              checkins={checkins}
              today={today}
              onChanged={onChanged}
            />
          ))}
        </div>
      )}

      {activeHabits.length > 0 && (
        <dl className="mt-6 grid grid-cols-2 gap-3">
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <dd className="font-display flex items-center gap-1.5 text-2xl font-semibold">
              <Flame className="h-5 w-5 text-[var(--accent)]" aria-hidden />
              {bestStreak}
            </dd>
            <dt className="mt-0.5 text-xs uppercase tracking-wide text-[var(--dim)]">
              Best current streak
            </dt>
          </div>
          <div className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <dd className="font-display text-2xl font-semibold">
              {checkins.filter((c) => isDone(c.status)).length}
            </dd>
            <dt className="mt-0.5 text-xs uppercase tracking-wide text-[var(--dim)]">
              Days done, all habits
            </dt>
          </div>
        </dl>
      )}

      <div className="mt-8">
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="font-display text-2xl font-semibold">Funded goals</h2>
          <button
            type="button"
            onClick={goGoals}
            className="shrink-0 text-sm font-medium text-[var(--accent)]"
          >
            All goal cards
          </button>
        </div>
        {fundedGoals.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--dim)]">
            No funded goals yet. Write your goal cards, then fund only the top
            3–5 — everything else is off the table for the year.
          </p>
        ) : (
          <ul className="mt-3 space-y-2">
            {fundedGoals.map((g) => (
              <li
                key={g.id}
                className="flex items-baseline gap-2 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
              >
                <CircleCheck className="h-4 w-4 shrink-0 translate-y-0.5 text-[var(--sage)]" aria-hidden />
                <span className="text-sm">
                  <span className="font-semibold">{g.title}</span>
                  {g.why && <span className="text-[var(--dim)]"> — {g.why}</span>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

function HabitTodayCard({
  habit,
  checkins,
  today,
  onChanged,
}: {
  habit: Habit;
  checkins: Checkin[];
  today: string;
  onChanged: () => void;
}) {
  const [error, setError] = useState("");
  const map = useMemo(() => mapFor(checkins, habit.id), [checkins, habit.id]);
  const todayStatus = map.get(today);
  const streak = streakOf(map, today);
  const week = useMemo(() => {
    const days: Array<{ key: string; status: CheckinStatus | undefined }> = [];
    for (let i = 6; i >= 0; i--) {
      const k = shiftKey(today, -i);
      days.push({ key: k, status: map.get(k) });
    }
    return days;
  }, [map, today]);

  const check = useMutation({
    mutationFn: async (status: CheckinStatus) =>
      await api.checkIn({ habitId: habit.id, date: today, status, note: "" }),
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (e) => setError(errText(e, "Could not save today's check-in.")),
  });

  const clear = useMutation({
    mutationFn: async () => await api.clearCheckIn({ habitId: habit.id, date: today }),
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (e) => setError(errText(e, "Could not undo that check-in.")),
  });

  const options: Array<{ status: CheckinStatus; label: string; hint: string }> = [
    { status: "full", label: "Full version done", hint: habit.full_version || "The whole habit" },
    { status: "micro", label: "Micro version done", hint: habit.micro_version || "The shrunk version" },
    { status: "missed", label: "Missed today", hint: "Come back tomorrow — never twice" },
  ];

  return (
    <article className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-5 py-5 shadow-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-2xl font-semibold leading-tight">{habit.name}</h3>
        {streak > 0 && (
          <span className="inline-flex items-center gap-1 text-sm font-medium text-[var(--accent)]">
            <Flame className="h-4 w-4" aria-hidden />
            {streak}-day streak
          </span>
        )}
      </div>
      {habit.month_label && (
        <p className="mt-0.5 text-sm text-[var(--dim)]">{habit.month_label}</p>
      )}

      <div
        className="mt-4 flex items-center gap-1.5"
        role="img"
        aria-label={`Last 7 days: ${week.map((d) => `${prettyDay(d.key)} ${d.status ?? "not logged"}`).join(", ")}`}
      >
        {week.map((d) => (
          <span key={d.key} className="flex flex-col items-center gap-1">
            <span
              className={`h-3.5 w-3.5 rounded-full ${
                d.status === "full"
                  ? "bg-[var(--sage)]"
                  : d.status === "micro"
                    ? "bg-[var(--accent)]"
                    : d.status === "missed"
                      ? "bg-red-400"
                      : "border border-[var(--border)] bg-[var(--bg)]"
              }`}
            />
            <span className="text-[10px] uppercase text-[var(--dim)]">
              {new Date(`${d.key}T00:00:00`).toLocaleDateString(undefined, { weekday: "narrow" })}
            </span>
          </span>
        ))}
        <span className="ml-2 text-xs text-[var(--dim)]">last 7 days</span>
      </div>

      <div className="mt-4 grid gap-2" role="group" aria-label={`Check in for ${habit.name}`}>
        {options.map((opt) => {
          const selected = todayStatus === opt.status;
          return (
            <button
              key={opt.status}
              type="button"
              aria-pressed={selected}
              disabled={check.isPending}
              onClick={() => check.mutate(opt.status)}
              className={`rounded-xl border px-4 py-3 text-left transition-colors disabled:opacity-60 ${
                selected
                  ? opt.status === "missed"
                    ? "border-red-400 bg-red-50 dark:bg-red-950/40"
                    : "border-[var(--sage)] bg-[var(--sage-soft)]"
                  : "border-[var(--border)] bg-[var(--bg)]"
              }`}
            >
              <span className="block text-sm font-semibold">
                {opt.label}
                {selected && " ✓"}
              </span>
              <span className="block text-sm text-[var(--dim)]">{opt.hint}</span>
            </button>
          );
        })}
      </div>

      {habit.reward && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Earned reward: <span className="text-[var(--text)]">{habit.reward}</span>
        </p>
      )}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {todayStatus && (
        <button
          type="button"
          disabled={clear.isPending}
          onClick={() => clear.mutate()}
          className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-[var(--dim)] disabled:opacity-60"
        >
          <Undo2 className="h-4 w-4" aria-hidden />
          Undo today's check-in
        </button>
      )}
    </article>
  );
}

/* ---------------- Goals (Year horizon) ---------------- */

function GoalsTab({ goals, onChanged }: { goals: Goal[]; onChanged: () => void }) {
  const [showAdd, setShowAdd] = useState(false);
  const [filter, setFilter] = useState<"all" | GoalStatus>("all");
  const fundedCount = goals.filter((g) => g.funded && g.status === "active").length;

  const visible = goals
    .filter((g) => filter === "all" || g.status === filter)
    .slice()
    .sort((a, b) => Number(b.funded) - Number(a.funded) || b.id - a.id);

  return (
    <section aria-label="Goal cards for the year" className="pt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Goal cards</h2>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          aria-expanded={showAdd}
          className="shrink-0 text-sm font-medium text-[var(--accent)]"
        >
          {showAdd ? "Cancel" : "New goal card"}
        </button>
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--dim)]">
        One card per goal, four lines: what you want, how hard it is, why you
        want it, and how you hope to feel when you get there. Refine easy and
        impossible goals until they're hard enough to force a change — then,
        like a board, fund only the top 3–5. Everything else is off the table.
      </p>
      <p className="mt-2 text-sm font-medium">
        {fundedCount} of 3–5 priorities funded
        {fundedCount > 5 && (
          <span className="text-[var(--accent)]">
            {" "}
            — that's more than the system allows; un-fund the extras.
          </span>
        )}
      </p>

      {showAdd && (
        <GoalForm
          onDone={() => {
            setShowAdd(false);
            onChanged();
          }}
        />
      )}

      {goals.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Filter goals by status">
          {(["all", "active", "achieved", "paused", "dropped"] as const).map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                filter === f
                  ? "bg-[var(--text)] text-[var(--bg)]"
                  : "border border-[var(--border)] bg-[var(--surface)]"
              }`}
            >
              {f === "all" ? `All (${goals.length})` : GOAL_STATUS_LABEL[f]}
            </button>
          ))}
        </div>
      )}

      {visible.length === 0 ? (
        <p className="mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--dim)]">
          {goals.length === 0
            ? "No goal cards yet. Write the first one — what you want, how hard it is, why, and the feeling at the end."
            : "No goals with that status."}
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {visible.map((g) => (
            <GoalCard key={g.id} goal={g} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}

function GoalForm({
  goal,
  onDone,
}: {
  goal?: Goal;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(goal?.title ?? "");
  const [difficulty, setDifficulty] = useState<Difficulty>(goal?.difficulty ?? "hard");
  const [why, setWhy] = useState(goal?.why ?? "");
  const [feeling, setFeeling] = useState(goal?.feeling ?? "");
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      goal
        ? await api.updateGoal({
            id: goal.id,
            title: title.trim(),
            difficulty,
            why: why.trim(),
            feeling: feeling.trim(),
            notes: notes.trim(),
          })
        : await api.addGoal({
            title: title.trim(),
            difficulty,
            why: why.trim(),
            feeling: feeling.trim(),
            funded: false,
            notes: notes.trim(),
          }),
    onSuccess: onDone,
    onError: (e) => setError(errText(e, "Could not save that goal card.")),
  });

  const submit = () => {
    if (!title.trim()) {
      setError("Line one first: what do you want?");
      return;
    }
    save.mutate();
  };

  return (
    <form
      className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={goal ? `goal-title-${goal.id}` : "goal-title-new"} className="block text-sm font-medium">
        1 · What you want
      </label>
      <input
        id={goal ? `goal-title-${goal.id}` : "goal-title-new"}
        {...FIELDS.addGoal.title}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="e.g. Run a half marathon by October"
        className={inputCls}
      />
      <fieldset className="mt-3">
        <legend className="text-sm font-medium">2 · How hard is it?</legend>
        <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Difficulty">
          {(Object.keys(DIFFICULTY_LABEL) as Difficulty[]).map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={difficulty === d}
              onClick={() => setDifficulty(d)}
              className={`rounded-full px-4 py-1.5 text-sm font-medium ${
                difficulty === d
                  ? "bg-[var(--text)] text-[var(--bg)]"
                  : "border border-[var(--border)] bg-[var(--bg)]"
              }`}
            >
              {DIFFICULTY_LABEL[d]}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-sm text-[var(--dim)]">
          Easy won't stretch you; impossible may need more than a year — break
          a moonshot into milestones and put the first one on this card. Aim
          for hard.
        </p>
      </fieldset>
      <label htmlFor={goal ? `goal-why-${goal.id}` : "goal-why-new"} className="mt-3 block text-sm font-medium">
        3 · Why you want it <span className="font-normal text-[var(--dim)]">(the line to underline)</span>
      </label>
      <textarea
        id={goal ? `goal-why-${goal.id}` : "goal-why-new"}
        {...FIELDS.addGoal.why}
        value={why}
        onChange={(e) => setWhy(e.target.value)}
        rows={2}
        placeholder="Not the goal itself — the meaning under it. Freedom? Health? Proof to yourself?"
        className={textareaCls}
      />
      <label htmlFor={goal ? `goal-feeling-${goal.id}` : "goal-feeling-new"} className="mt-3 block text-sm font-medium">
        4 · How you hope to feel when you get there
      </label>
      <input
        id={goal ? `goal-feeling-${goal.id}` : "goal-feeling-new"}
        {...FIELDS.addGoal.feeling}
        value={feeling}
        onChange={(e) => setFeeling(e.target.value)}
        placeholder="e.g. Proud, calm, free"
        className={inputCls}
      />
      <label htmlFor={goal ? `goal-notes-${goal.id}` : "goal-notes-new"} className="mt-3 block text-sm font-medium">
        Notes <span className="font-normal text-[var(--dim)]">(optional)</span>
      </label>
      <textarea
        id={goal ? `goal-notes-${goal.id}` : "goal-notes-new"}
        {...FIELDS.addGoal.notes}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="Milestones, deadlines, anything that belongs on this card."
        className={textareaCls}
      />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {save.isPending ? "Saving…" : goal ? "Save changes" : "Add goal card"}
      </button>
    </form>
  );
}

function GoalCard({ goal: g, onChanged }: { goal: Goal; onChanged: () => void }) {
  const [showEdit, setShowEdit] = useState(false);
  const [error, setError] = useState("");

  const update = useMutation({
    mutationFn: async (args: Parameters<typeof api.updateGoal>[0]) =>
      await api.updateGoal(args),
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (e) => setError(errText(e, "Could not update that goal.")),
  });

  const del = useMutation({
    mutationFn: async () => await api.deleteGoal({ id: g.id }),
    onSuccess: onChanged,
    onError: (e) => setError(errText(e, "Could not delete that goal.")),
  });

  const difficultyCls =
    g.difficulty === "hard"
      ? "bg-[var(--sage-soft)] text-[var(--sage)]"
      : g.difficulty === "easy"
        ? "bg-[var(--surface-alt)] text-[var(--dim)]"
        : "bg-[var(--accent-soft)] text-[var(--accent)]";

  return (
    <li
      className={`rounded-[var(--radius)] border bg-[var(--surface)] px-4 py-4 ${
        g.funded ? "border-[var(--accent)]" : "border-[var(--border)]"
      }`}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="font-display text-2xl font-semibold leading-tight">{g.title}</p>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${difficultyCls}`}>
          {DIFFICULTY_LABEL[g.difficulty]}
        </span>
        {g.funded && (
          <span className="rounded-full bg-[var(--accent)] px-2.5 py-0.5 text-xs font-semibold text-white">
            Funded priority
          </span>
        )}
        {g.status !== "active" && (
          <span className="text-sm text-[var(--dim)]">{GOAL_STATUS_LABEL[g.status]}</span>
        )}
      </div>
      {g.why && (
        <p className="mt-2 max-w-prose text-base leading-relaxed">
          <span className="font-medium underline decoration-[var(--accent)] decoration-2 underline-offset-4">
            Why:
          </span>{" "}
          {g.why}
        </p>
      )}
      {g.feeling && (
        <p className="mt-1 text-sm text-[var(--dim)]">
          The feeling at the end: <span className="text-[var(--text)]">{g.feeling}</span>
        </p>
      )}
      {g.notes && !showEdit && (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{g.notes}</p>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-pressed={g.funded}
          disabled={update.isPending}
          onClick={() => update.mutate({ id: g.id, funded: !g.funded })}
          className={`rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
            g.funded
              ? "border border-[var(--accent)] text-[var(--accent)]"
              : "bg-[var(--accent)] text-white"
          }`}
        >
          {g.funded ? "Un-fund" : "Fund this goal"}
        </button>
        <label className="sr-only" htmlFor={`goal-status-${g.id}`}>
          Status for {g.title}
        </label>
        <select
          id={`goal-status-${g.id}`}
          value={g.status}
          onChange={(e) => update.mutate({ id: g.id, status: e.target.value as GoalStatus })}
          className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
        >
          {(Object.keys(GOAL_STATUS_LABEL) as GoalStatus[]).map((s) => (
            <option key={s} value={s}>
              {GOAL_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setShowEdit((s) => !s)}
          aria-expanded={showEdit}
          className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
        >
          {showEdit ? "Close" : "Edit"}
        </button>
        <DeleteButton
          onDelete={() => del.mutate()}
          pending={del.isPending}
          label={`Confirm delete goal ${g.title}`}
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {showEdit && (
        <div className="mt-2">
          <GoalForm
            goal={g}
            onDone={() => {
              setShowEdit(false);
              onChanged();
            }}
          />
        </div>
      )}
    </li>
  );
}

/* ---------------- Plan (Quarter premortem + Month habit) ---------------- */

function PlanTab({
  goals,
  premortem,
  habits,
  onChanged,
}: {
  goals: Goal[];
  premortem: Premortem[];
  habits: Habit[];
  onChanged: () => void;
}) {
  return (
    <div className="pt-6">
      <PremortemSection goals={goals} premortem={premortem} onChanged={onChanged} />
      <HabitsSection goals={goals} habits={habits} onChanged={onChanged} />
    </div>
  );
}

function PremortemSection({
  goals,
  premortem,
  onChanged,
}: {
  goals: Goal[];
  premortem: Premortem[];
  onChanged: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const quarter = currentQuarterLabel();
  const goalTitle = (id: number | null) =>
    id ? goals.find((g) => g.id === id)?.title : undefined;

  return (
    <section aria-label="Quarterly premortem">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Quarter premortem</h2>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          aria-expanded={showAdd}
          className="shrink-0 text-sm font-medium text-[var(--accent)]"
        >
          {showAdd ? "Cancel" : "Name a fear"}
        </button>
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--dim)]">
        Visualising success feels good — and can backfire. Do what Alex
        Honnold did before Free Solo instead: on day one of the quarter,
        imagine it's the last day and your goals failed dramatically. Name
        every fear — internal, behavioural, external — then give each one an
        if-then plan. A fear you have a name for is a fear you'll have a plan
        for.
      </p>

      {showAdd && (
        <PremortemForm
          goals={goals}
          defaultQuarter={quarter}
          onDone={() => {
            setShowAdd(false);
            onChanged();
          }}
        />
      )}

      {premortem.length === 0 ? (
        <p className="mt-5 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--dim)]">
          No fears named for {quarter} yet. Picture the quarter ending in
          failure — what went wrong? Write that down first.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {premortem.map((p) => (
            <PremortemCard
              key={p.id}
              item={p}
              goals={goals}
              goalTitle={goalTitle(p.goal_id)}
              onChanged={onChanged}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function PremortemForm({
  item,
  goals,
  defaultQuarter,
  onDone,
}: {
  item?: Premortem;
  goals: Goal[];
  defaultQuarter: string;
  onDone: () => void;
}) {
  const [quarter, setQuarter] = useState(item?.quarter ?? defaultQuarter);
  const [fear, setFear] = useState(item?.fear ?? "");
  const [ifThen, setIfThen] = useState(item?.if_then ?? "");
  const [goalId, setGoalId] = useState<string>(
    item?.goal_id ? String(item.goal_id) : "",
  );
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      item
        ? await api.updatePremortem({
            id: item.id,
            quarter: quarter.trim(),
            fear: fear.trim(),
            ifThen: ifThen.trim(),
            goalId: goalId ? Number(goalId) : null,
          })
        : await api.addPremortem({
            quarter: quarter.trim(),
            fear: fear.trim(),
            ifThen: ifThen.trim(),
            goalId: goalId ? Number(goalId) : null,
          }),
    onSuccess: onDone,
    onError: (e) => setError(errText(e, "Could not save that premortem item.")),
  });

  const submit = () => {
    if (!fear.trim()) {
      setError("Name the fear first — specifically.");
      return;
    }
    save.mutate();
  };

  const suffix = item ? `-${item.id}` : "-new";
  return (
    <form
      className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`pm-quarter${suffix}`} className="block text-sm font-medium">
            Quarter
          </label>
          <input
            id={`pm-quarter${suffix}`}
            {...FIELDS.addPremortem.quarter}
            value={quarter}
            onChange={(e) => setQuarter(e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`pm-goal${suffix}`} className="block text-sm font-medium">
            Goal it threatens <span className="font-normal text-[var(--dim)]">(optional)</span>
          </label>
          <select
            id={`pm-goal${suffix}`}
            value={goalId}
            onChange={(e) => setGoalId(e.target.value)}
            className={inputCls}
          >
            <option value="">Any / all goals</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <label htmlFor={`pm-fear${suffix}`} className="mt-3 block text-sm font-medium">
        The fear — why the quarter failed
      </label>
      <textarea
        id={`pm-fear${suffix}`}
        {...FIELDS.addPremortem.fear}
        value={fear}
        onChange={(e) => setFear(e.target.value)}
        rows={2}
        placeholder="e.g. Travel in February wipes out two weeks and the habit never restarts"
        className={textareaCls}
      />
      <label htmlFor={`pm-ifthen${suffix}`} className="mt-3 block text-sm font-medium">
        If-then plan
      </label>
      <textarea
        id={`pm-ifthen${suffix}`}
        {...FIELDS.addPremortem.ifThen}
        value={ifThen}
        onChange={(e) => setIfThen(e.target.value)}
        rows={2}
        placeholder="If that happens, then I will…"
        className={textareaCls}
      />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {save.isPending ? "Saving…" : item ? "Save changes" : "Add fear + plan"}
      </button>
    </form>
  );
}

function PremortemCard({
  item: p,
  goals,
  goalTitle,
  onChanged,
}: {
  item: Premortem;
  goals: Goal[];
  goalTitle?: string;
  onChanged: () => void;
}) {
  const [showEdit, setShowEdit] = useState(false);
  const [error, setError] = useState("");

  const del = useMutation({
    mutationFn: async () => await api.deletePremortem({ id: p.id }),
    onSuccess: onChanged,
    onError: (e) => setError(errText(e, "Could not delete that item.")),
  });

  return (
    <li className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        {p.quarter && (
          <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-0.5 text-xs font-semibold text-[var(--dim)]">
            {p.quarter}
          </span>
        )}
        {goalTitle && <span className="text-sm text-[var(--dim)]">Threatens: {goalTitle}</span>}
      </div>
      <p className="font-display mt-1.5 text-xl font-semibold leading-snug">{p.fear}</p>
      {p.if_then ? (
        <p className="mt-2 rounded-lg bg-[var(--sage-soft)] px-3 py-2 text-sm leading-relaxed">
          <span className="font-semibold">If-then:</span> {p.if_then}
        </p>
      ) : (
        <p className="mt-2 text-sm text-[var(--accent)]">
          No plan yet — give this fear an if-then rule.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowEdit((s) => !s)}
          aria-expanded={showEdit}
          className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
        >
          {showEdit ? "Close" : "Edit"}
        </button>
        <DeleteButton
          onDelete={() => del.mutate()}
          pending={del.isPending}
          label="Confirm delete premortem item"
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {showEdit && (
        <PremortemForm
          item={p}
          goals={goals}
          defaultQuarter={p.quarter}
          onDone={() => {
            setShowEdit(false);
            onChanged();
          }}
        />
      )}
    </li>
  );
}

function HabitsSection({
  goals,
  habits,
  onChanged,
}: {
  goals: Goal[];
  habits: Habit[];
  onChanged: () => void;
}) {
  const [showAdd, setShowAdd] = useState(false);
  const active = habits.filter((h) => h.status === "active");
  const past = habits.filter((h) => h.status !== "active");

  return (
    <section aria-label="Monthly habit" className="mt-12">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Month: one habit</h2>
        <button
          type="button"
          onClick={() => setShowAdd((s) => !s)}
          aria-expanded={showAdd}
          className="shrink-0 text-sm font-medium text-[var(--accent)]"
        >
          {showAdd ? "Cancel" : "New habit"}
        </button>
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--dim)]">
        Your brain is a prediction machine — it bets every morning that you'll
        stay the same, and willpower can't override it. Pick the biggest
        problem from your premortem and commit to ONE habit against it for 30
        days. Define the micro version now, while you're rested. At month's
        end, make one call: keep it, adjust it, or replace it.
      </p>

      {showAdd && (
        <HabitForm
          goals={goals}
          onDone={() => {
            setShowAdd(false);
            onChanged();
          }}
        />
      )}

      {active.length === 0 && !showAdd ? (
        <p className="mt-5 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--dim)]">
          No active habit. One habit, 30 days — that's the whole monthly step.
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {active.map((h) => (
            <HabitCard key={h.id} habit={h} goals={goals} onChanged={onChanged} />
          ))}
        </ul>
      )}

      {past.length > 0 && (
        <>
          <h3 className="font-display mt-8 text-xl font-semibold">Past habits</h3>
          <ul className="mt-3 space-y-3">
            {past.map((h) => (
              <HabitCard key={h.id} habit={h} goals={goals} onChanged={onChanged} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function HabitForm({
  habit,
  goals,
  onDone,
}: {
  habit?: Habit;
  goals: Goal[];
  onDone: () => void;
}) {
  const [name, setName] = useState(habit?.name ?? "");
  const [fullVersion, setFullVersion] = useState(habit?.full_version ?? "");
  const [microVersion, setMicroVersion] = useState(habit?.micro_version ?? "");
  const [reward, setReward] = useState(habit?.reward ?? "");
  const [monthLabel, setMonthLabel] = useState(
    habit?.month_label ?? currentMonthLabel(),
  );
  const [goalId, setGoalId] = useState<string>(
    habit?.goal_id ? String(habit.goal_id) : "",
  );
  const [notes, setNotes] = useState(habit?.notes ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      habit
        ? await api.updateHabit({
            id: habit.id,
            name: name.trim(),
            fullVersion: fullVersion.trim(),
            microVersion: microVersion.trim(),
            reward: reward.trim(),
            monthLabel: monthLabel.trim(),
            goalId: goalId ? Number(goalId) : null,
            notes: notes.trim(),
          })
        : await api.addHabit({
            name: name.trim(),
            fullVersion: fullVersion.trim(),
            microVersion: microVersion.trim(),
            reward: reward.trim(),
            monthLabel: monthLabel.trim(),
            goalId: goalId ? Number(goalId) : null,
            notes: notes.trim(),
          }),
    onSuccess: onDone,
    onError: (e) => setError(errText(e, "Could not save that habit.")),
  });

  const submit = () => {
    if (!name.trim()) {
      setError("Name the habit first.");
      return;
    }
    if (!microVersion.trim()) {
      setError(
        "Define the micro version now — it's what protects the habit on your worst day.",
      );
      return;
    }
    save.mutate();
  };

  const suffix = habit ? `-${habit.id}` : "-new";
  return (
    <form
      className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label htmlFor={`habit-name${suffix}`} className="block text-sm font-medium">
        The habit
      </label>
      <input
        id={`habit-name${suffix}`}
        {...FIELDS.addHabit.name}
        value={name}
        onChange={(e) => setName(e.target.value)}
        placeholder="e.g. Lights out at 11:30 pm"
        className={inputCls}
      />
      <label htmlFor={`habit-full${suffix}`} className="mt-3 block text-sm font-medium">
        Full version <span className="font-normal text-[var(--dim)]">(a good day)</span>
      </label>
      <input
        id={`habit-full${suffix}`}
        {...FIELDS.addHabit.fullVersion}
        value={fullVersion}
        onChange={(e) => setFullVersion(e.target.value)}
        placeholder="e.g. Phone to night mode 9 pm, laptop off 11:15, lights out 11:30"
        className={inputCls}
      />
      <label htmlFor={`habit-micro${suffix}`} className="mt-3 block text-sm font-medium">
        Micro version <span className="font-normal text-[var(--dim)]">(your worst day — shrink, don't skip)</span>
      </label>
      <input
        id={`habit-micro${suffix}`}
        {...FIELDS.addHabit.microVersion}
        value={microVersion}
        onChange={(e) => setMicroVersion(e.target.value)}
        placeholder="e.g. In bed by midnight, phone face-down"
        className={inputCls}
      />
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`habit-reward${suffix}`} className="block text-sm font-medium">
            Reward <span className="font-normal text-[var(--dim)]">(earn it)</span>
          </label>
          <input
            id={`habit-reward${suffix}`}
            {...FIELDS.addHabit.reward}
            value={reward}
            onChange={(e) => setReward(e.target.value)}
            placeholder="e.g. Rolled ice cream after lights-out streak"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor={`habit-month${suffix}`} className="block text-sm font-medium">
            Month
          </label>
          <input
            id={`habit-month${suffix}`}
            {...FIELDS.addHabit.monthLabel}
            value={monthLabel}
            onChange={(e) => setMonthLabel(e.target.value)}
            className={inputCls}
          />
        </div>
      </div>
      <label htmlFor={`habit-goal${suffix}`} className="mt-3 block text-sm font-medium">
        Goal it serves <span className="font-normal text-[var(--dim)]">(optional)</span>
      </label>
      <select
        id={`habit-goal${suffix}`}
        value={goalId}
        onChange={(e) => setGoalId(e.target.value)}
        className={inputCls}
      >
        <option value="">Not tied to one goal</option>
        {goals.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </select>
      <label htmlFor={`habit-notes${suffix}`} className="mt-3 block text-sm font-medium">
        Notes <span className="font-normal text-[var(--dim)]">(optional)</span>
      </label>
      <textarea
        id={`habit-notes${suffix}`}
        {...FIELDS.addHabit.notes}
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        rows={2}
        placeholder="What makes it enjoyable? What did the end-of-month review decide?"
        className={textareaCls}
      />
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-4 rounded-full bg-[var(--accent)] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {save.isPending ? "Saving…" : habit ? "Save changes" : "Start this habit"}
      </button>
    </form>
  );
}

function HabitCard({
  habit: h,
  goals,
  onChanged,
}: {
  habit: Habit;
  goals: Goal[];
  onChanged: () => void;
}) {
  const [showEdit, setShowEdit] = useState(false);
  const [error, setError] = useState("");
  const goalTitle = h.goal_id ? goals.find((g) => g.id === h.goal_id)?.title : undefined;

  const update = useMutation({
    mutationFn: async (status: HabitStatus) =>
      await api.updateHabit({ id: h.id, status }),
    onSuccess: () => {
      setError("");
      onChanged();
    },
    onError: (e) => setError(errText(e, "Could not update that habit.")),
  });

  const del = useMutation({
    mutationFn: async () => await api.deleteHabit({ id: h.id }),
    onSuccess: onChanged,
    onError: (e) => setError(errText(e, "Could not delete that habit.")),
  });

  return (
    <li className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <p className="font-display text-2xl font-semibold leading-tight">{h.name}</p>
        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            h.status === "active"
              ? "bg-[var(--sage-soft)] text-[var(--sage)]"
              : "bg-[var(--surface-alt)] text-[var(--dim)]"
          }`}
        >
          {HABIT_STATUS_LABEL[h.status]}
        </span>
        {h.month_label && <span className="text-sm text-[var(--dim)]">{h.month_label}</span>}
      </div>
      {goalTitle && <p className="mt-1 text-sm text-[var(--dim)]">Serves: {goalTitle}</p>}
      <dl className="mt-3 space-y-1.5 text-sm leading-relaxed">
        {h.full_version && (
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 font-semibold">Full</dt>
            <dd>{h.full_version}</dd>
          </div>
        )}
        {h.micro_version && (
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 font-semibold">Micro</dt>
            <dd>{h.micro_version}</dd>
          </div>
        )}
        {h.reward && (
          <div className="flex gap-2">
            <dt className="w-14 shrink-0 font-semibold">Reward</dt>
            <dd>{h.reward}</dd>
          </div>
        )}
      </dl>
      {h.notes && !showEdit && (
        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">{h.notes}</p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor={`habit-status-${h.id}`}>
          End-of-month call for {h.name}
        </label>
        <select
          id={`habit-status-${h.id}`}
          value={h.status}
          onChange={(e) => update.mutate(e.target.value as HabitStatus)}
          className="rounded-full border border-[var(--border)] bg-[var(--bg)] px-3 py-1.5 text-sm"
        >
          {(Object.keys(HABIT_STATUS_LABEL) as HabitStatus[]).map((s) => (
            <option key={s} value={s}>
              {HABIT_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => setShowEdit((s) => !s)}
          aria-expanded={showEdit}
          className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
        >
          {showEdit ? "Close" : "Edit"}
        </button>
        <DeleteButton
          onDelete={() => del.mutate()}
          pending={del.isPending}
          label={`Confirm delete habit ${h.name}`}
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {showEdit && (
        <HabitForm
          habit={h}
          goals={goals}
          onDone={() => {
            setShowEdit(false);
            onChanged();
          }}
        />
      )}
    </li>
  );
}

/* ---------------- Review (Week horizon) ---------------- */

function ReviewTab({
  habits,
  checkins,
  reviews,
  onChanged,
}: {
  habits: Habit[];
  checkins: Checkin[];
  reviews: Review[];
  onChanged: () => void;
}) {
  const today = dayKey(new Date());
  const [showForm, setShowForm] = useState(false);

  const last7 = useMemo(() => {
    const keys = new Set<string>();
    for (let i = 0; i < 7; i++) keys.add(shiftKey(today, -i));
    return checkins.filter((c) => keys.has(c.date));
  }, [checkins, today]);

  const stats = [
    { label: "Days done (7 days)", value: String(last7.filter((c) => isDone(c.status)).length) },
    { label: "Micro saves (7 days)", value: String(last7.filter((c) => c.status === "micro").length) },
    { label: "Missed (7 days)", value: String(last7.filter((c) => c.status === "missed").length) },
    { label: "Reviews written", value: String(reviews.length) },
  ];

  return (
    <section aria-label="Weekly review" className="pt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-display text-3xl font-semibold">Sunday review</h2>
        <button
          type="button"
          onClick={() => setShowForm((s) => !s)}
          aria-expanded={showForm}
          className="shrink-0 text-sm font-medium text-[var(--accent)]"
        >
          {showForm ? "Cancel" : "Write this week's"}
        </button>
      </div>
      <p className="mt-2 max-w-prose text-sm leading-relaxed text-[var(--dim)]">
        Fifteen minutes, once a week, three questions: What did I commit to?
        What did I miss twice? What needs to change? One weekly review catches
        a miss; the next one makes sure it was the only one. When something is
        off track, ask why before you judge it — fitness, learning, and
        building take time to show results.
      </p>

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div
            key={s.label}
            className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-3"
          >
            <dd className="font-display text-2xl font-semibold">{s.value}</dd>
            <dt className="mt-0.5 text-xs uppercase tracking-wide text-[var(--dim)]">{s.label}</dt>
          </div>
        ))}
      </dl>

      {habits.length > 0 && (
        <p className="mt-3 text-sm text-[var(--dim)]">
          Habits tracked: {habits.map((h) => h.name).join(" · ")}
        </p>
      )}

      {showForm && (
        <ReviewForm
          onDone={() => {
            setShowForm(false);
            onChanged();
          }}
        />
      )}

      {reviews.length === 0 ? (
        <p className="mt-6 rounded-[var(--radius)] border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-[var(--dim)]">
          No reviews yet. The first Sunday you sit down for fifteen minutes,
          the weekly loop of the system starts.
        </p>
      ) : (
        <ul className="mt-6 space-y-3">
          {reviews.map((r) => (
            <ReviewCard key={r.id} review={r} onChanged={onChanged} />
          ))}
        </ul>
      )}
    </section>
  );
}

function ReviewForm({
  review,
  onDone,
}: {
  review?: Review;
  onDone: () => void;
}) {
  const [committed, setCommitted] = useState(review?.committed ?? "");
  const [missedTwice, setMissedTwice] = useState(review?.missed_twice ?? "");
  const [changeNeeded, setChangeNeeded] = useState(review?.change_needed ?? "");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      review
        ? await api.updateReview({
            id: review.id,
            committed: committed.trim(),
            missedTwice: missedTwice.trim(),
            changeNeeded: changeNeeded.trim(),
          })
        : await api.addReview({
            date: dayKey(new Date()),
            committed: committed.trim(),
            missedTwice: missedTwice.trim(),
            changeNeeded: changeNeeded.trim(),
          }),
    onSuccess: onDone,
    onError: (e) => setError(errText(e, "Could not save that review.")),
  });

  const submit = () => {
    if (!committed.trim() && !missedTwice.trim() && !changeNeeded.trim()) {
      setError("Answer at least one of the three questions.");
      return;
    }
    save.mutate();
  };

  const suffix = review ? `-${review.id}` : "-new";
  const fields: Array<{
    id: string;
    label: string;
    value: string;
    set: (v: string) => void;
    placeholder: string;
    field: Record<string, unknown>;
  }> = [
    {
      id: `review-committed${suffix}`,
      label: "1 · What did I commit to?",
      value: committed,
      set: setCommitted,
      placeholder: "The habit and the goals you said yes to this week…",
      field: FIELDS.addReview.committed,
    },
    {
      id: `review-missed${suffix}`,
      label: "2 · What did I miss twice?",
      value: missedTwice,
      set: setMissedTwice,
      placeholder: "Anything missed two days running — and why, honestly…",
      field: FIELDS.addReview.missedTwice,
    },
    {
      id: `review-change${suffix}`,
      label: "3 · What needs to change?",
      value: changeNeeded,
      set: setChangeNeeded,
      placeholder: "One concrete change for next week, or 'nothing — just needs more time'…",
      field: FIELDS.addReview.changeNeeded,
    },
  ];

  return (
    <form
      className="mt-4 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {fields.map((f, i) => (
        <div key={f.id} className={i > 0 ? "mt-3" : ""}>
          <label htmlFor={f.id} className="block text-sm font-medium">
            {f.label}
          </label>
          <textarea
            id={f.id}
            {...f.field}
            value={f.value}
            onChange={(e) => f.set(e.target.value)}
            rows={3}
            placeholder={f.placeholder}
            className={textareaCls}
          />
        </div>
      ))}
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      <button
        type="submit"
        disabled={save.isPending}
        className="mt-4 rounded-full bg-[var(--sage)] px-6 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {save.isPending ? "Saving…" : review ? "Save changes" : "Save this week's review"}
      </button>
    </form>
  );
}

function ReviewCard({ review: r, onChanged }: { review: Review; onChanged: () => void }) {
  const [showEdit, setShowEdit] = useState(false);
  const [error, setError] = useState("");

  const del = useMutation({
    mutationFn: async () => await api.deleteReview({ id: r.id }),
    onSuccess: onChanged,
    onError: (e) => setError(errText(e, "Could not delete that review.")),
  });

  const rows: Array<{ label: string; value: string }> = [
    { label: "Committed to", value: r.committed },
    { label: "Missed twice", value: r.missed_twice },
    { label: "Needs to change", value: r.change_needed },
  ].filter((row) => row.value.trim().length > 0);

  return (
    <li className="rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-4 py-4">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
        Week of {prettyDay(r.date)}
      </p>
      <dl className="mt-2 space-y-2.5">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-sm font-semibold">{row.label}</dt>
            <dd className="whitespace-pre-wrap text-sm leading-relaxed">{row.value}</dd>
          </div>
        ))}
      </dl>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setShowEdit((s) => !s)}
          aria-expanded={showEdit}
          className="rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium"
        >
          {showEdit ? "Close" : "Edit"}
        </button>
        <DeleteButton
          onDelete={() => del.mutate()}
          pending={del.isPending}
          label="Confirm delete review"
        />
      </div>
      {error && <p className="mt-2 text-sm text-red-700">{error}</p>}
      {showEdit && (
        <ReviewForm
          review={r}
          onDone={() => {
            setShowEdit(false);
            onChanged();
          }}
        />
      )}
    </li>
  );
}

/* ---------------- Guide (the system, explained) ---------------- */

function GuideTab() {
  return (
    <section aria-label="The five-horizon system, explained" className="pt-6">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
        The system behind this app
      </p>
      <h2 className="font-display mt-2 text-4xl font-semibold leading-tight">
        Forget motivation. Build the bridge.
      </h2>
      <p className="mt-3 max-w-prose text-base leading-relaxed">
        Every year we set ambitious goals, and every year we abandon most of
        them — not for lack of motivation, but because we write a wish list,
        call it a plan, and miss the crucial bridge between the goal and the
        daily habit. This system, from Sandeep Swadia — who used it as a CEO
        and board member to turn annual targets into daily execution — builds
        that bridge across five time horizons. Each horizon solves a different
        problem, from picking the right goals to still delivering on your
        worst day.
      </p>
      <p className="mt-2 text-sm text-[var(--dim)]">
        Source:{" "}
        <a
          href={VIDEO_URL}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-[var(--accent)] underline underline-offset-2"
        >
          “Forget Motivation. If You're Serious About 2027, Learn This Goal
          Setting System” — Sandeep Swadia (YouTube)
        </a>
      </p>

      <GuideHorizon
        step="Year"
        title="Goal cards, and fund only 3–5"
        where="The Goals tab"
        body={[
          "Most annual goals fail before January 1st, because a list is not a plan: make 50% more money, get promoted, run a marathon, learn AI, read 50 books, travel to 12 countries — all in one year. Companies face the same flood of goals; the hardest part of annual planning is deciding what NOT to fund.",
          "The tool is the goal card. Take one card per goal and write four lines by hand: what you want, how hard it is, why you want it (underline this one), and how you hope to feel when you get there. Most people only ever write the first line.",
          "There are three kinds of goals. An easy goal asks nothing of you — read six books when you already read five — so you get bored. A hard goal forces a change: you can't swim, and you will swim a full length by summer. An impossible goal is either against the odds (Olympic gymnast, starting now) or depends on decisions you can't control (you control how you interview, not whether you're hired). Don't abandon moonshots — break them into milestones and put the first milestone in the coming year. Then refine every easy and impossible card until it becomes a hard goal.",
          "Watch the second trap: confusing the means with the meaning. You may think you want a coaching business, when what you really want is freedom and independence. If you don't know your true why, you lose your way at the first headwind. Finally, do what every board does: look at all your cards and fund only the top three to five priorities. Everything else is off the table.",
        ]}
      />

      <GuideHorizon
        step="Quarter"
        title="Run a premortem, not a fantasy"
        where="The Plan tab — Quarter premortem"
        body={[
          "Visualising success feels great, but it can backfire. Alex Honnold climbed El Capitan — 3,000 feet of vertical wall in Yosemite — with no rope, no harness, no safety net. He did not prepare by picturing himself at the top. He used negative visualisation: move by move, what could go wrong, including how he might fall and where. He rehearsed the whole climb with ropes, memorised every movement, kept detailed notebooks, and named every fear. He couldn't change the consequence of falling, so he focused on what he could change — the probability of falling.",
          "A CEO Sandeep advised does the same every quarter: on January 1st she imagines it's March 31st and the company has missed every goal, then writes down why. You can do the same. Step one, predict failure: imagine the quarter's last day and your goals failed dramatically. Step two, name every fear — every internal, behavioural, or external risk that caused the breakdown. Step three, build if-then plans: for each failure, a rule. If X happens, I'll do Y. A fear you have a name for is a fear you'll have a plan for.",
        ]}
      />

      <GuideHorizon
        step="Month"
        title="One habit, thirty days"
        where="The Plan tab — Month: one habit"
        body={[
          "Your brain is a prediction machine: every morning it bets you'll stay the same, and it takes weeks to teach it something new. Sandeep's sleep prescription from his pulmonologist was simple — lights out 11:30 pm, up at 6 am, for 28 days to reset the circadian cycle. A University College London team found an action becomes a habit in 66 days on average — but the range ran from 18 to 254 days, so give it time.",
          "The monthly rule: take the biggest problem from your quarterly premortem, find ONE habit that addresses it, and practise that habit for at least the next 30 days. The problem between you and your goal demands more than willpower. Two tools keep you consistent. Earn it: keep a reward you love (his is rolled ice cream, waiting in the freezer) and take it only after the hard habit is done. And make the habit itself enjoyable while you do it — a favourite playlist in the gym, a book you love by the bed. At the end of the month, make one call: keep the habit, adjust it, or replace it.",
        ]}
      />

      <GuideHorizon
        step="Week"
        title="Never miss twice"
        where="The Review tab — Sunday review"
        body={[
          "A habit doesn't die on the day you miss. It dies the day after. Psychologists call the trap the “what the hell effect”: once you've broken the rule, you stop caring about it. In truth, missing a single day makes no real difference; missing repeatedly does.",
          "So make one rule: never miss twice. When you miss a day — and you will — come back the next day and reward the return. Then, every week, do a quick 15-minute Sunday review and write down the answers to three questions: What did I commit to? What did I miss twice? What needs to change? When something is off track, ask why — too much work, or the right path that simply needs more time? Fitness, learning, and building a business only show results after a while.",
        ]}
      />

      <GuideHorizon
        step="Day"
        title="Shrink it, don't skip it"
        where="The Today tab"
        body={[
          "It all comes down to one question: what will you do on your worst day? When life is collapsing, shrink your effort — never skip the habit. Can't do a full hour? Do ten minutes. Can't read a chapter? Read one page. Can't make five calls? Make one.",
          "The reason is dopamine — not the feel-good chemical, but the anticipation chemical, the wanting that gets you up and going. Cheap dopamine is instant and effortless: the scrolls, the likes, the vending machine. Expensive dopamine is earned: finishing the chapter, closing the deal, the last mile of the run. On a good day you can choose the expensive kind; on your worst day — four hours of sleep, a deadline, a sick kid — cheap dopamine wins every time. Protect the expensive kind three ways: define your small version in advance, while you're rested; switch to it immediately the moment fatigue or chaos hits; and keep cheap dopamine physically out of reach where you can.",
          "And be patient with yourself. You will always overestimate what you can do in one year, and underestimate what you can do in ten. Your future self is counting on what you do today.",
        ]}
      />
    </section>
  );
}

function GuideHorizon({
  step,
  title,
  where,
  body,
}: {
  step: string;
  title: string;
  where: string;
  body: string[];
}) {
  return (
    <article className="mt-8 rounded-[var(--radius)] border border-[var(--border)] bg-[var(--surface)] px-5 py-5">
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--accent)]">
        {step} · <span className="normal-case tracking-normal text-[var(--dim)]">{where}</span>
      </p>
      <h3 className="font-display mt-1.5 text-2xl font-semibold leading-snug">{title}</h3>
      {body.map((para, i) => (
        <p key={i} className="mt-3 max-w-prose text-base leading-relaxed">
          {para}
        </p>
      ))}
    </article>
  );
}
