# Goal Setting System

A web app for setting and tracking goals with Sandeep Swadia's five-horizon system (Year / Quarter / Month / Week / Day), from his video "Forget Motivation. If You're Serious About 2027, Learn This Goal Setting System" (https://youtu.be/pHnTFbcfPTg).

## What it does

- **Year — Goal Cards:** handwritten-style goal cards with four lines — what you want, difficulty (easy / hard / impossible), why you want it (underlined), and the feeling you're after. Only the top 3–5 priorities are "funded".
- **Quarter — Premortem:** predict failure, name every fear, and build an if-then plan for each ("If X happens, I'll do Y").
- **Month — One Habit:** one 30-day habit addressing the biggest premortem problem, with a full version and a pre-defined micro (worst-day) version, a reward, and an end-of-month call: keep / adjust / replace.
- **Week — Never Miss Twice:** a 15-minute Sunday review with three questions — what did I commit to, what did I miss twice, what needs to change — plus streaks and history.
- **Day — Shrink, Don't Skip:** daily check-ins (full / micro / missed) against the habit, with the micro version ready for chaotic days.
- **Guide:** the full system write-up from the video, with the source video credited and linked.

## Run it

Built with the Muse space runtime (Bun + React + TypeScript + drizzle). The `@hatch/space-sdk` dependency resolves from that environment.

```sh
bun install
bun run build
bun run typecheck
```

Goal cards, premortem items, habits, check-ins, and reviews live in the app's database (`app.db`), which is not committed here. The app starts empty — goals are the user's own records, so nothing is seeded.

## Deploying

To run this app outside Muse — on Vercel or Cloudflare, with Neon or Supabase Postgres instead of the built-in SQLite file — see [DEPLOYMENT.md](DEPLOYMENT.md). It is a port, not a config change: the database, the action RPC, and the client build each need the swap described there.
