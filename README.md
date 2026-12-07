# Goal Setting System

A web app for setting and tracking goals with Sandeep Swadia's five-horizon system (Year / Quarter / Month / Week / Day), from his video "Forget Motivation. If You're Serious About 2027, Learn This Goal Setting System" (https://youtu.be/pHnTFbcfPTg).

## What it does

- **Year — Goal Cards:** handwritten-style goal cards with four lines — what you want, difficulty (easy / hard / impossible), why you want it (underlined), and the feeling you're after. Only the top 3–5 priorities are "funded".
- **Quarter — Premortem:** predict failure, name every fear, and build an if-then plan for each ("If X happens, I'll do Y").
- **Month — One Habit:** one 30-day habit addressing the biggest premortem problem, with a full version and a pre-defined micro (worst-day) version, a reward, and an end-of-month call: keep / adjust / replace.
- **Week — Never Miss Twice:** a 15-minute Sunday review with three questions — what did I commit to, what did I miss twice, what needs to change — plus streaks and history.
- **Day — Shrink, Don't Skip:** daily check-ins (full / micro / missed) against the habit, with the micro version ready for chaotic days.
- **Guide:** the full system write-up from the video, with the source video credited and linked.

## MCP — let AI agents read and write goals

The live deployment also speaks MCP (Model Context Protocol) over
Streamable HTTP, so any MCP-compatible AI agent can read and write the
goal data with your permission.

- Endpoint: `POST https://goals.prishanfernando.com/mcp`
- Protocol: MCP 2025-03-26, JSON-RPC 2.0
- Auth: `Authorization: Bearer <token>` on every request — no token (or a
  wrong one) gets HTTP 401. The token is a Cloudflare Worker secret
  (`MCP_TOKEN`); it is not in this repo and is never printed here.
- Tools (16): `get_state`, `add_goal`, `update_goal`, `delete_goal`,
  `add_premortem`, `update_premortem`, `delete_premortem`, `add_habit`,
  `update_habit`, `delete_habit`, `check_in`, `clear_check_in`,
  `add_review`, `update_review`, `delete_review`, `get_guide` — each one
  mirrors the app's own action, with the same validation.
- Resource: `goal-system://guide` — the full five-horizon system write-up
  as Markdown (also available through the `get_guide` tool).

Example client config (Claude Desktop / any MCP client with Streamable
HTTP support — put your token in the `Authorization` header):

```json
{
  "mcpServers": {
    "goal-setting-system": {
      "url": "https://goals.prishanfernando.com/mcp",
      "headers": {
        "Authorization": "Bearer <your-token>"
      }
    }
  }
}
```

The MCP server code lives in the Cloudflare port
(`server/src/mcp.ts` and `server/src/guide.ts` under
`~/workspace/cloudflare-deploy/goal-setting-system/`), not in this repo —
this repo is the Muse-hosted app; see DEPLOYMENT.md for the port.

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
