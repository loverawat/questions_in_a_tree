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
  screen lists all your saved flows, most-recently-*opened* first; open one
  to keep reading/branching, or start a new one. Rename or delete a flow any
  time.
- **Resumes where you left off** — reopening a flow (even from a different
  device) takes you back to the node you were last reading, not the root,
  and that node opens scrolled to where you left off in it.
- **Search across every flow** — the home screen's search box matches
  questions and answers in every saved flow at once (not just flow names),
  with a highlighted snippet showing where it matched; clicking a result
  jumps straight to that node.
- **Folders** — nest flows into folders and subfolders (to any depth) to
  keep things organized as they grow. A new flow lands in whichever folder
  you're currently browsing; existing flows can be moved between folders any
  time. Deleting a folder deletes everything inside it, with confirmation.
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
- **Resizable split on desktop** — drag the divider between the tree and the
  detail panel to whatever ratio you prefer (remembered on that device);
  double-click it to snap the tree closed for a full-width reading view,
  double-click again to bring it back. Mobile keeps its own separate
  tree/detail toggle, unaffected by any of this.

## Requirements

- Node.js 20+
- The [`claude` CLI](https://github.com/anthropics/claude-code) installed and
  authenticated on your machine (the app shells out to `claude` on `PATH` —
  no API key is configured by this app itself).

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Ask a question to start
a tree.

## Opening it from another device (e.g. your phone)

`next dev` listens on all network interfaces, so it's already reachable from
other devices on the same WiFi — you just need an address for it. Three
things to know:

- **There is no login.** `next dev` binds to your whole LAN by default (it
  prints a "Network: http://<your-ip>:3000" URL), and this app has no
  authentication in front of it — anyone on the same WiFi who knows or scans
  for that address can open it, read your saved tree flows, ask questions on
  your `claude` usage, or delete things. Fine for a trusted home network used
  only by you; if that's not your situation, put it behind something like
  Tailscale instead of relying on WiFi privacy alone.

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
  app/
    api/nodes/...        API routes: create/read/delete nodes, SSE stream,
                          stop/edit/regenerate/rename/move
    api/folders/...       API routes: create/rename/delete folders
    page.tsx, layout.tsx
  components/             Flow list (home screen), folders, tree canvas,
                           node cards, detail panel, markdown renderer,
                           code blocks, question forms
  context/TreeContext.tsx Client-side tree + folder state, SSE subscriptions
  lib/
    db.ts                 SQLite schema + queries
    claude-runner.ts       Spawns/streams/kills the claude CLI per node
    prompt.ts              Builds each node's prompt from its ancestor chain
  types.ts
```

## Known limitations

- Single local user — no auth, no multi-device sync.
- If the dev server restarts mid-generation, that node stays stuck at
  "generating" (Stop + Regenerate it to recover).
- No export yet. See [`future_work.md`](./future_work.md) for deferred
  features (currently: moving a folder into another folder).

## License

Private / unlicensed — personal project.
