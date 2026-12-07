DROP TABLE entries;
--> statement-breakpoint
CREATE TABLE goals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  difficulty TEXT NOT NULL DEFAULT 'hard',
  why TEXT NOT NULL DEFAULT '',
  feeling TEXT NOT NULL DEFAULT '',
  funded INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE premortem_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  quarter TEXT NOT NULL DEFAULT '',
  fear TEXT NOT NULL,
  if_then TEXT NOT NULL DEFAULT '',
  goal_id INTEGER,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE habits (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  full_version TEXT NOT NULL DEFAULT '',
  micro_version TEXT NOT NULL DEFAULT '',
  reward TEXT NOT NULL DEFAULT '',
  month_label TEXT NOT NULL DEFAULT '',
  goal_id INTEGER,
  status TEXT NOT NULL DEFAULT 'active',
  notes TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE checkins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  habit_id INTEGER NOT NULL,
  date TEXT NOT NULL,
  status TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX checkins_habit_date ON checkins (habit_id, date);
--> statement-breakpoint
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  committed TEXT NOT NULL DEFAULT '',
  missed_twice TEXT NOT NULL DEFAULT '',
  change_needed TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
