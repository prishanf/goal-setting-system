# Data Plan

## Context provenance
- `Watch the video at https://youtu.be/pHnTFbcfPTg — or get its transcript if watching directly is not possible. The video is about building a system for goal setting` (verbatim build request; the video's system is the app's content model)
- `Build a simple live app like Speaking Practice (same look and feel, same stack)` (verbatim build request; Speaking Practice's theme, tab bar, and stack were read directly from ~/workspace/ts-spaces/speaking-practice/ and mirrored)
- `Keep it simple, mobile-friendly (he uses apps mostly on his phone), and easy to navigate` (verbatim build request; drives the fixed bottom tab bar and one-column phone-first layout)
- Speaking improvement / goal context in MEMORY.md: the user tracks goals with Muse and uses the Speaking Practice app daily on his phone (standing context; confirms phone-first, streak-style daily use fits)

## Tested sources
### YouTube video metadata (oEmbed + watch page)
**Used by**: Guide tab content, video attribution, source link in the app
**Test command**: `curl -s "https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=pHnTFbcfPTg&format=json"` and `browser.open` on the handed-off youtu.be URL
**Sample output**: title "Forget Motivation. If You're Serious About 2027, Learn This Goal Setting System", author_name "Sandeep Swadia", author_url https://www.youtube.com/@SandeepSwadia; page description names the 5-horizon system (Year / Quarter / Month / Week / Day) for achieving goals in 2027
**Processing**: Title, creator, and the verbatim video URL from the build request are shown in the Guide tab with a link out to the video. No other video data is fetched at runtime.

### YouTube auto-generated English transcript
**Used by**: Guide tab (full system write-up) and the field/horizon design of every table
**Test command**: `python3` with `youtube_transcript_api` — `YouTubeTranscriptApi().fetch("pHnTFbcfPTg", languages=["en"])` after the direct timedtext endpoint returned empty bodies
**Sample output**: 2,715-word transcript. System extracted verbatim from it: YEAR — handwritten Goal Cards with 4 lines (what you want / difficulty easy-hard-impossible / why, underlined / feeling when you get there), refine easy and impossible goals into hard ones, break moonshots into milestones, fund only the top 3–5 priorities; QUARTER — premortem via negative visualization (Alex Honnold, Free Solo): (1) predict failure, (2) name every fear, (3) build if-then plans ("If X happens, I'll do Y"); MONTH — pick ONE habit for 30 days addressing the biggest premortem problem, habit forms in ~66 days on average (UCL, range 18–254), reward it and make it enjoyable, end-of-month call: keep / adjust / replace; WEEK — "Never Miss Twice" rule (a habit dies the day after the miss; the what-the-hell effect), 15-minute Sunday review with 3 questions (What did I commit to? What did I miss twice? What needs to change?); DAY — shrink, don't skip: pre-define a micro version, switch to it immediately when chaos hits, protect expensive dopamine from cheap dopamine.
**Processing**: Each horizon maps to app structure — Goals tab = Year goal cards; Plan tab = Quarter premortem (fear + if-then) and Month habit (full + micro version, reward, keep/adjust/replace status); Today tab = Day check-in (full / micro / missed) with Never-Miss-Twice surfacing; Review tab = Sunday review's 3 questions plus streaks and history. Guide tab carries the full explanation with the video credited and linked.

### Speaking Practice artifact (design + stack reference)
**Used by**: theme.css, layout, tab bar, action patterns
**Test command**: read of ~/workspace/ts-spaces/speaking-practice/client/src/theme.css, App.tsx, server/src/schema.ts and actions.ts
**Sample output**: Newsreader serif display font; warm paper palette (--bg #f6f1e8, --surface #fffdf8, --accent #c05621 burnt orange, --sage #5b7553, --radius 14px, dark-mode variants); fixed bottom tab bar with 5 tabs and count badges; single getState action + per-entity add/update/delete actions; max-w-3xl column
**Processing**: Same palette, font, radius, tab-bar pattern, and action shape reused so the two apps feel like siblings. Copied as design tokens only — no Speaking Practice data enters this app.

## Long-term data behavior
- **Refresh policy**: None — all rows are user-entered in the app; no external feed, no cron. getState reads the live tables on every open.
- **Growth**: User adds goal cards, premortem entries, habits, daily check-ins, and weekly reviews over time; lists are newest-first and unbounded (check-ins are one row per habit per day, upserted).
- **Ordering**: Goals: funded first, then newest. Check-ins and reviews: date descending. Habits: active first.
- **Time semantics**: Check-in dates are the user's local calendar day (YYYY-MM-DD string chosen in the client); streaks and Never-Miss-Twice are computed from those day strings, not server timestamps. created_at is a creation instant rendered viewer-local.

## Rejected approaches
- **Tried**: Direct YouTube timedtext API (`/api/timedtext?...&fmt=json3`)
  **Why rejected**: Returned empty bodies from this environment; the youtube-transcript-api package returned the full English transcript instead.
- **Tried**: Seeding example goals/habits so the first screen looks full
  **Why rejected**: This is a user-entry tracker; the user's goals are his own records and must not be invented. The app starts empty with honest empty states; the Guide tab carries the video's content instead.

Imagery not needed: the app is a text-and-progress tracker in the Speaking Practice visual language (type, color, cards); it has no photographic subjects, and the video thumbnail is YouTube's property linked out to, not embedded.
