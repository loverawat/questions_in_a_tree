# Questions in a Tree

A local web app for exploring a topic by branching questions instead of
scrolling a linear chat. Ask a question, get an answer from the **Claude Code
CLI**, then select any part of that answer (or nothing at all) and ask a
follow-up — it becomes a child node. Follow-ups can have their own
follow-ups, so the conversation grows as a tree you can navigate, not a
transcript you have to scroll:

```
Q: What is the Pythagorean theorem?
 ├─ Q: Show me this as Python code
 │   └─ Q: What does math.isclose do here?
 └─ Q: Does this generalize to non-Euclidean geometry?
```

Every node is answered by its own fresh `claude` CLI invocation, streamed
live into the page as it's generated — no generic spinner, you watch the
answer get written. Any node can be stopped mid-generation, edited and
re-asked, or regenerated, and none of that blocks reading or asking questions
anywhere else in the tree: any number of nodes can be generating at once.

## Features

- **Named, saved "tree flows"** — every root question starts its own named
  tree flow, persisted to disk (SQLite) as soon as it's created. The home
  screen lists all your saved flows; open one to keep reading/branching, or
  start a new one. Rename or delete a flow any time.
- **Branching follow-ups** — ask about a highlighted excerpt of an answer, or
  just ask a fresh follow-up with no selection; both become child nodes.
- **Live streaming answers** — powered by the `claude` CLI's `stream-json`
  output, not polling.
- **Stop / Edit / Regenerate**, independently per node, without blocking
  anything else in the tree.
- **Math rendering** via LaTeX (KaTeX) — inline and block.
- **Syntax-highlighted code blocks** with a language label and copy button.
- **Auto-laid-out tree canvas** (pan/zoom) showing the whole conversation
  structure at a glance, plus a detail panel for reading/asking.

## Requirements

- Node.js 20+
- The [`claude` CLI](https://github.com/anthropics/claude-code) installed and
  authenticated on your machine (the app shells out to `claude` on `PATH` —
  no API key is configured by this app itself).

## Getting started

```bash
cp .env.example .env.local   # set APP_PASSCODE in there — see below
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Ask a question to start
a tree.

## Passcode gate

Every route — pages and API alike — is behind a simple passcode
(`src/middleware.ts`). This exists because `next dev` listens on your whole
LAN by default (it prints a "Network: http://<your-ip>:3000" URL), so without
a gate anyone on the same WiFi could open the app. Set the passcode in
`.env.local` (gitignored, never committed):

```
APP_PASSCODE=your-passcode-here
```

If it's not set, `/login` will tell you so instead of silently failing. This
is a lightweight deterrent for a personal LAN tool, not hardened security —
it doesn't encrypt traffic (that's just whatever your WiFi already does) and
the cookie is a long-lived hash of the passcode, not a rotating session. For
real security (e.g. using this away from home), put it behind something like
Tailscale instead.

## Opening it from another device (e.g. your phone)

`next dev` listens on all network interfaces, so it's already reachable from
other devices on the same WiFi — you just need an address for it. Two things
to know:

- Next.js blocks a dev server's JS/HMR assets when the page is loaded from an
  origin other than `localhost`, unless that origin is explicitly allowed —
  otherwise the page looks like it loads but nothing on it is interactive
  (buttons do nothing, forms don't submit). `next.config.ts` allows the
  laptop's mDNS/Bonjour hostname (`http://<your-mac-hostname>.local:3000` —
  find yours with `scutil --get LocalHostName` on macOS) rather than a LAN
  IP, since the hostname stays the same across every WiFi network while the
  IP changes on each one. Update `allowedDevOrigins` only if you rename the
  machine, not when you switch networks. (mDNS needs both devices on the
  same WiFi and multicast not blocked — true for typical home networks, not
  guaranteed on locked-down corporate/guest ones; if `.local` ever doesn't
  resolve, fall back to the LAN IP shown in the terminal's "Network:" line
  and add that IP to `allowedDevOrigins` instead.)
- Chrome/Safari will show "Not secure" in the address bar — that's expected
  and just means the connection is plain HTTP (normal for local dev), not a
  sign anything is broken.

## Tech stack

Next.js 16 (App Router, TypeScript) · SQLite (`better-sqlite3`) ·
Server-Sent Events for streaming · `@xyflow/react` + `dagre` for the tree
canvas · `react-markdown` + `remark-math`/`rehype-katex` + `rehype-highlight`
for rendering answers.

See [`CLAUDE.md`](./CLAUDE.md) for a deeper dive into the architecture and
the reasoning behind it.

## Project structure

```
src/
  middleware.ts            Passcode gate — runs in front of every route
  app/
    login/page.tsx         Passcode entry screen
    api/login, api/logout   Set/clear the auth cookie
    api/nodes/...        API routes: create/read/delete nodes, SSE stream,
                          stop/edit/regenerate/rename
    page.tsx, layout.tsx
  components/             Flow list (home screen), tree canvas, node cards,
                           detail panel, markdown renderer, code blocks,
                           question forms
  context/TreeContext.tsx Client-side tree state + SSE subscriptions
  lib/
    db.ts                 SQLite schema + queries
    claude-runner.ts       Spawns/streams/kills the claude CLI per node
    prompt.ts              Builds each node's prompt from its ancestor chain
    auth.ts                Passcode hashing/verification used by middleware
  types.ts
```

## Known limitations

- Single local user — no auth, no multi-device sync.
- If the dev server restarts mid-generation, that node stays stuck at
  "generating" (Stop + Regenerate it to recover).
- No search, filter, or export yet.

## License

Private / unlicensed — personal project.
