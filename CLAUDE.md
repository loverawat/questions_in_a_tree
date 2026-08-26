@AGENTS.md

# Questions in a Tree

**Stack at a glance:** Next.js 16 (App Router, TypeScript) · SQLite
(`better-sqlite3`) · `@xyflow/react` + `dagre` for the tree canvas ·
`react-markdown` + `remark-math`/`rehype-katex` + `rehype-highlight` for
answer rendering · no ORM, no auth, no external services — the only outbound
process this app runs is the local `claude` CLI.

## What this is

A local, single-user web app for exploring a topic by branching questions instead
of scrolling a linear chat. You ask a question, the **Claude Code CLI** (`claude`)
answers it, and then — while reading that answer — you can select any part of it
(or nothing at all) and ask a follow-up. That follow-up becomes a **child node**
of the answer it came from. Follow-ups can have their own follow-ups, forever,
so the whole conversation forms a tree instead of a single thread:

```
Q: What is the Pythagorean theorem?              (level 1, root)
 └─ Q: Show me this as Python code                 (level 2, follow-up)
     └─ Q: What does math.isclose do here?          (level 3, follow-up on the code)
 └─ Q: Does this generalize to non-Euclidean geometry?  (level 2, another follow-up)
```

Each node is answered **independently** by spawning a fresh, stateless `claude`
CLI invocation — the model has no memory between nodes. Instead, every node's
prompt is built from its ancestor chain (root → ... → parent, each as a Q/A
pair) plus, if the follow-up was asked about a highlighted excerpt, that exact
excerpt. This is what gives a child node "context" without giving it the whole
app's history or letting unrelated branches bleed into each other.

A tree rooted at one initial question is called a **tree flow**. Every flow is
named (auto-derived from its root question if you don't name it, renameable
any time) and persisted to SQLite on disk the moment it's created — there's no
manual save step. The home screen (`FlowListView`) lists every saved flow with
its name, node count, and last-updated time; opening one (`FlowView`) scopes
the canvas + detail panel to just that flow's subtree. Any number of flows can
be generating at once regardless of which one is open or even whether any is
open — asking a follow-up, or starting a brand new flow, never blocks or
interrupts anything else in flight. That's the point of the SSE +
background-job architecture described below.

## Why it's built this way

- **Claude is invoked via the CLI, not the API directly.** Each node spawns
  `claude -p "<prompt>" --output-format stream-json --verbose --include-partial-messages
  --no-session-persistence --tools "" --append-system-prompt "<formatting rules>"`
  as a subprocess. `--tools ""` disables all tool use (this is a pure Q&A
  answer engine, not an agent that should read/write files), and stdin is
  explicitly closed (`stdio: ["ignore", ...]`) so the CLI doesn't stall waiting
  for piped input. The CLI is invoked with `cwd` set to a dedicated,
  `CLAUDE.md`-free scratch directory (`.claude-runtime/`, gitignored) so this
  repo's own `CLAUDE.md` / project context never leaks into the answers it
  generates about arbitrary user questions.
- **No generic loading spinner.** Since the CLI's `stream-json` output streams
  real text deltas (not just a progress percentage), the "in progress" state
  *is* the answer growing in place, live, exactly like watching Claude Code
  type. Before the first token arrives there's a small animated indicator
  (pulsing dots + a cycling phrase + an elapsed-time counter) as a placeholder
  — see `GeneratingIndicator.tsx`.
- **Stop / Edit / do-other-things are all independent of any one view.**
  Generation is a server-side background job keyed by node id
  (`src/lib/claude-runner.ts`), not something tied to a browser tab or the
  currently-open panel. "Stop" kills that node's subprocess and keeps whatever
  text streamed so far. "Edit" stops the node, lets you rewrite the question,
  and restarts generation for the same node. Meanwhile every other node keeps
  generating (or can be started) regardless of what's stopped, edited, or
  being read — the client reconnects to a node's live stream over
  Server-Sent Events whenever it's opened, so switching away and back never
  loses anything.
- **Math and code.** Answers are told (via system prompt) to write LaTeX
  (`$...$` / `$$...$$`) and fenced, language-tagged code blocks. The client
  renders Markdown with `react-markdown` + `remark-math`/`rehype-katex` for
  math and `rehype-highlight` for syntax-highlighted, copy-button code blocks.

## Architecture

- **No authentication, by deliberate choice — this is exposed to your whole
  LAN.** `next dev` binds to all network interfaces by default (it prints a
  "Network: http://<lan-ip>:3000" URL), and there's no login in front of it,
  so anyone on the same WiFi can reach it. A passcode gate (middleware +
  cookie) existed earlier in this project's history and was deliberately
  removed at the user's request to simplify phone/tablet access, with the
  tradeoff made explicit at the time. If you re-add auth, keep it as a
  separate concern from `allowedDevOrigins` below — they're unrelated
  mechanisms (one's about who can use the app, the other's about whether the
  dev server's JS loads at all), and conflating them wastes time debugging.
- **`allowedDevOrigins` (`next.config.ts`).** Controls whether the browser is
  allowed to fetch the dev server's JS/HMR chunks when the page was loaded
  from a non-`localhost` origin — without it, a phone/tablet on the LAN gets
  a page that looks like it loaded but has no working JS (buttons do
  nothing). Set to the machine's mDNS/Bonjour hostname (`<hostname>.local`,
  from `scutil --get LocalHostName` on macOS) rather than a LAN IP,
  specifically so it survives switching WiFi networks without a code edit —
  the hostname is constant, the IP isn't. Falls back to needing the LAN IP
  added instead only on networks that block mDNS multicast (some
  corporate/guest WiFi).
- **Next.js (App Router, TypeScript)** — one codebase, one dev server. API
  routes both handle CRUD on the tree and stream subprocess output back to the
  browser.
- **SQLite** (`better-sqlite3`, `data/tree.db`, gitignored) — one `nodes`
  table: `id, parent_id, level, name, last_viewed_node_id, last_opened_at,
  question, highlighted_text, answer, status, error_message, started_at,
  created_at, updated_at`. `status` is one of `pending | generating | done |
  error | stopped`. `name`, `last_viewed_node_id`, and `last_opened_at` are
  only ever set on root nodes (`parent_id IS NULL`) — a "tree flow" *is* a
  root node plus its descendants, so flow-level metadata lives on its root
  row rather than a separate table. Deleting a node cascades to its
  descendants (`ON DELETE CASCADE`, `PRAGMA foreign_keys = ON`), so deleting
  a flow's root deletes the whole flow. `db.ts` runs `ALTER TABLE ... ADD
  COLUMN` migration guards (checked via `PRAGMA table_info`) for each of
  these, added after the initial schema, so existing local databases pick
  them up without a reset — `last_opened_at` additionally backfills from
  `updated_at` on first run so pre-existing flows get a sane initial sort
  position instead of tying at "never opened".
- **Folders are a separate table, purely for organizing flows on the home
  screen — never involved in a node's ancestor/descendant relationships.**
  `folders(id, parent_folder_id, name, created_at, updated_at)`, self-
  referencing the same way `nodes.parent_id` does, so nesting to any depth
  falls out for free. `nodes.folder_id` (nullable, root nodes only — same
  convention as `name`) says which folder a flow sits directly in; `NULL`
  means top-level. Both `folders.parent_folder_id` and `nodes.folder_id` are
  `ON DELETE CASCADE`, added via `ALTER TABLE ... ADD COLUMN` for the
  latter — deleting a folder cascades through subfolders *and* through any
  flows directly inside them, which then cascades *again* via
  `nodes.parent_id` to delete each flow's entire descendant tree, all from
  one `DELETE FROM folders WHERE id = ?`. This multi-hop cascade was
  verified directly against better-sqlite3 before relying on it (folders →
  flows → follow-ups → follow-ups-of-follow-ups, one delete, everything
  gone) — see the `DELETE /api/folders/[id]` route, which stops any live
  generation for everything about to disappear before issuing that delete.
  Moving a flow between folders (`POST /api/nodes/[id]/move`, root nodes
  only) and creating a folder both deliberately skip `updated_at`, same
  reasoning as `last_viewed_node_id`/`last_opened_at` above — organizing
  isn't "activity". Moving a *folder* into another folder isn't implemented
  (needs cycle prevention that creating-in-place and flow-moves don't) — see
  `future_work.md`.
- **`MoveToFolderDialog.tsx`** — the app's first true modal overlay (`fixed
  inset-0` backdrop), everything else so far has been inline-positioned
  popovers. Deliberately not a flat `<select>` of every folder (that was
  the first cut — degrades badly once there are more than a handful): it's
  a drill-down browser mirroring the same breadcrumb navigation
  `FlowListView` already uses (so it's zero new interaction pattern to
  learn), paired with a search box that flat-matches every folder by name
  regardless of depth for jumping straight there. The two are mutually
  exclusive — typing a query replaces the drill-down view with search
  results, clearing it goes back. Browsing state here is independent of the
  home screen's own `currentFolderId` (always starts at Root).
- **`src/lib/claude-runner.ts`** — the job manager. An in-memory
  `Map<nodeId, Job>` tracks the live subprocess per generating node; a Node
  `EventEmitter` (channel = node id) broadcasts `{type: "delta", text}` and
  `{type: "status", node}` events to any subscriber. This is intentionally
  in-memory / single-process — fine for a local single-user tool; a server
  restart mid-generation leaves that node's row as `generating` forever (a
  known limitation, see below).
- **`src/lib/prompt.ts`** — builds the per-node prompt from its ancestor
  chain + highlighted excerpt, and the system prompt with the
  Markdown/LaTeX/code formatting rules.
- **API routes** (`src/app/api/nodes/...`):
  - `GET /api/nodes`, `POST /api/nodes` (create root or child, kicks off
    generation)
  - `GET/DELETE /api/nodes/[id]`
  - `GET /api/nodes/[id]/stream` — Server-Sent Events; sends the node's
    current state immediately, then live deltas/status until a terminal
    state, then closes.
  - `POST /api/nodes/[id]/stop`, `/edit`, `/regenerate`, `/rename` (root
    nodes only — renames the flow)
- **Frontend** (`src/context/TreeContext.tsx` + `src/components/`) — one
  context holds *all* nodes client-side (every flow, all fetched up front)
  and owns the `EventSource` per in-flight node, so background generation
  keeps streaming regardless of which flow is open. It derives `flows: 
  FlowSummary[]` (name, node count, most-recent update, active/error state),
  sorted by `lastOpenedAt` (most-recently-*opened* first — deliberately not
  `updatedAt`, so a flow generating in the background finishing doesn't
  reorder the list out from under you while you're looking at something
  else) from the flat node map for `FlowListView`, and `scopedOrder` (just the
  active flow's subtree) for whichever flow is open. `currentFolderId` is
  separate from `activeFlowId` — you can be "browsing inside a folder" on
  the home screen without any flow open, and `FlowListView` filters `flows`
  to just `folderId === currentFolderId` itself (the context exposes the
  full unfiltered list too, since search needs to scan everything regardless
  of folder). `AppShell.tsx` switches
  between `FlowListView` (the flow picker / "+ start a new flow" home
  screen) and `FlowView` (header with a rename-in-place flow name + back
  button, wrapping `TreeCanvas` + `DetailPanel`) based on `activeFlowId`.
  `TreeCanvas.tsx` renders the open flow with `@xyflow/react` + `dagre`
  auto-layout; `DetailPanel.tsx` renders the selected node's full answer,
  handles text-selection → "Ask about this", and hosts
  Stop/Edit/Regenerate/Delete.
- **Responsive / mobile layout.** Below Tailwind's `md` breakpoint (768px —
  covers phones and iPad Mini portrait; iPad 10"+ and any landscape iPad
  clear it and get the full split view) `FlowView` shows the tree canvas OR
  the detail panel, never both, via `mobileView: "tree" | "detail"` in
  `TreeContext`. Tapping a node (`NodeCard`) switches to `"detail"`; a
  `← Tree` button (`md:hidden`, top of `DetailPanel`) switches back. The
  canvas is remounted (`key={mobileView}`) on every visibility toggle,
  because `@xyflow/react`'s `fitView` measures its container at mount time —
  mounting it while `display:none` (0×0) produces a garbage viewport, so it
  needs to freshly mount once it's actually visible and sized.
- **Desktop-only resizable split, gated entirely by CSS media queries, not
  JS viewport checks.** At `md`+, `FlowView` renders a drag handle between
  the canvas and `DetailPanel`; dragging sets the detail panel's width
  (clamped, min widths on both sides) via a `--detail-w` CSS custom
  property, applied through the Tailwind arbitrary-value class
  `md:!w-[var(--detail-w)]` — the `md:` prefix is what makes this
  desktop-only, not a JS check, so a value left over in `localStorage` from
  a wide window can never leak into the mobile layout even if the same
  browser later renders it narrow: the underlying CSS rule simply doesn't
  apply below the breakpoint, full stop. Double-clicking the handle snaps
  the canvas to 0 width for a full-width reading view (same mechanism, just
  setting `--detail-w: 100%` — flexbox squeezes the sibling canvas pane,
  which is plain `flex-1`, down to 0 automatically); double-clicking again
  restores the last width. Unlike the mobile tree/detail toggle above,
  React Flow does *not* need a remount here — the canvas pane is resized
  via CSS, never `display:none`, so it keeps a real (if momentarily 0×0)
  box the whole time and its own `ResizeObserver` picks the change back up
  correctly; verified via Playwright (drag, reload to confirm persistence,
  collapse, and restore, checking the canvas actually re-renders each time)
  before trusting that reasoning. Width and collapsed state are both
  `localStorage`-only (`qit:detailWidth`, `qit:canvasCollapsed`) — same
  "device-specific UI state doesn't belong in the database" reasoning as
  scroll position above.
- **Text-selection detection uses `document`'s `selectionchange` event, not
  `mouseup`.** `mouseup` only fires for a mouse-drag selection; it doesn't
  reliably fire for the touch long-press-and-drag or double-tap-to-select
  gestures on phones/tablets, which would silently break "Ask about this" on
  iOS/Android. `selectionchange` fires for any selection change regardless of
  input method (mouse, touch, keyboard, or programmatic), so one listener in
  `DetailPanel.tsx` covers all of them; it's filtered down to selections
  inside `answerRef` via `Range`/`Node` containment. Verified working under
  WebKit touch emulation (Playwright `devices["iPhone 14"]`), including the
  bubble tap → composer pre-filled with the quoted excerpt.
- **"Ask about this" opens an inline popover at the selection, not the
  bottom composer.** Tapping the selection bubble sets `floatingComposer`
  (position + clamped width + the quoted text) instead of the
  `composerOpen`/bottom-of-panel state used by the plain "+ Ask a follow-up"
  button (which has no anchor point to float near, so it keeps the bottom
  placement). The popover reuses `QuestionForm` as-is, just positioned
  absolutely inside the same `relative` `answerRef` container as the
  bubble. Horizontal position is clamped in JS to the container width so it
  never overflows on a narrow phone; vertical placement flips above vs.
  below the selection (via a `-translate-y-full` toggle, not a computed
  height, since popover height varies) based on remaining viewport space
  below the selection at open time. Dismisses on outside
  click/tap (`pointerdown` on `document`, checked against a `popoverRef`) or
  Escape.
- **Asking a follow-up does not navigate you to it.** `TreeContext.createNode`
  only auto-selects the new node for a brand-new root (`openFlow`, which has
  nothing else to "stay on"); for a follow-up (`parentId` set) it just
  upserts the node and opens its SSE stream, leaving `selectedId` — and thus
  what's shown in `DetailPanel` — untouched. This matters because a
  follow-up is asked *while reading* something; jumping away from that mid-
  read would defeat the point of the inline popover above it. Progress is
  still visible without navigating: the Follow-ups list in `DetailPanel`
  shows a live status dot + label per child (shared `statusMeta()` in
  `src/lib/status.ts`, also used by `NodeCard`), and the tree canvas shows
  the new node generating too.
- **Reopening a flow resumes where you left off — two different mechanisms
  for two different kinds of "position," deliberately split by where they
  live.** *Which node* you were reading is meaningful across devices (read
  on your laptop, resume on your phone), so it's persisted server-side: the
  root row's `last_viewed_node_id` (`POST /api/nodes/[id]/last-viewed`).
  `TreeContext`'s public `setSelectedId` is a wrapper around the raw
  `useState` setter that also calls `persistLastViewed` (updates local
  `nodes` state immediately so re-opening within the same session is
  correct even before the debounced ~400ms network write lands);
  `openFlow` reads it back, falling back to the root if that node no longer
  exists (deleted) or there's no history yet. *Scroll position within* a
  node's answer is device/viewport-specific — the same pixel offset means a
  different reading position on a phone vs. a laptop — so that's kept out
  of the database entirely and stored in `localStorage` per node id
  (`qit:scroll:<nodeId>`, debounced ~200ms on scroll, restored via
  `useLayoutEffect` keyed on `node?.id` in `DetailPanel` so it applies
  before paint). `deleteNode` cleans up the `localStorage` entries for
  whatever it deletes. Don't conflate these two — DB for "which node"
  (cross-device), `localStorage` for "how far down" (this device only).
- **Search (`FlowListView.tsx`) is a plain client-side substring scan, no
  backend endpoint, no search index/library.** `TreeContext` already holds
  every node's `question`/`answer` in memory for every flow up front (it has
  to, for background generation to keep streaming regardless of which flow
  is open — see above), so a case-insensitive `.includes()` over `order`
  (every node, every flow) on each keystroke is already fast enough at this
  scale; a heavier index (Fuse.js, SQL FTS5) would be solving a scale
  problem this app doesn't have. `findRootId()` walks a match's `parentId`
  chain up to find which flow it belongs to (for the result's flow-name
  label). Capped at `MAX_SEARCH_RESULTS` (50). Selecting a result calls
  `openFlow(flowId, nodeId)` — the `targetNodeId` param added specifically
  for this, jumping straight to that node (and persisting it as the flow's
  new last-viewed node) rather than `openFlow`'s normal resume-last-viewed
  behavior.

## Conventions

- **Styling**: Tailwind for layout/spacing utilities; colors always go through
  the CSS custom properties defined in `src/app/globals.css` (`--bg`,
  `--bg-card`, `--accent`, `--text-dim`, etc.), referenced as
  `style={{ color: "var(--text-dim)" }}` rather than hard-coded hex or
  Tailwind color classes. The app is dark-only (`className="dark"` is forced
  in `layout.tsx`) — there is no light theme to keep in sync.
- **State**: all tree state lives client-side in `TreeContext` (React
  Context), fetched once on load and then kept current via SSE. There's no
  global state library (Redux/Zustand/etc.) and it shouldn't need one at this
  scale.
- **No migration framework.** `src/lib/db.ts` runs `CREATE TABLE IF NOT EXISTS`
  on import, plus one-off `PRAGMA table_info` + `ALTER TABLE ... ADD COLUMN`
  guards for columns added after the initial schema (see `name`, above). If
  you add a new column, follow that same guard pattern rather than assuming
  `CREATE TABLE IF NOT EXISTS` will update existing databases — it won't. For
  anything more invasive than adding a nullable column (renaming/dropping a
  column, changing a type), it's simplest to just delete `data/tree.db*` and
  let it recreate during development.
- **No committed test suite.** This was built and verified with ad hoc
  Playwright driver scripts run against `npm run dev` (streaming generation,
  concurrent generation, stop/edit/regenerate, cascading delete, math/code
  rendering) rather than a checked-in test file. If you add real tests, wire
  them into `package.json` `scripts`.
- **Touch/small-screen first.** Every UI element must work on a phone or
  tablet with touch input, not just a laptop with a mouse — this app gets
  used from iPhone/iPad over the LAN, not only from a desktop browser.
  Concretely:
  - No fixed-pixel-width layout panels for primary UI (e.g. a `w-[440px]`
    detail pane). Use responsive Tailwind breakpoints, and when two panels
    can't fit side by side on a narrow screen, don't just let them
    collapse — pick an explicit narrow-screen layout (e.g. this app's
    tree/detail toggle in `FlowView` + `TreeContext.mobileView`) rather than
    letting a flex child get squeezed to 0 width.
  - Don't rely on mouse-only DOM events for something a touch user also
    needs to do. `mouseup` does not reliably fire for iOS's
    long-press-and-drag text selection; input-agnostic events like
    `selectionchange`, or explicit touch handling, are required for anything
    selection- or drag-based.
  - Anything that measures or lays out against its own container size (e.g.
    `@xyflow/react`'s `fitView`) will get a wrong/garbage result if it's
    ever mounted while hidden (`display:none`, 0×0) — either avoid mounting
    it hidden, or force a remount once it becomes visible.
  - Before calling a UI feature done, actually check it at real small-screen
    sizes (e.g. ~390×844 for a phone, 744×1133 and 810×1080+ for tablets) —
    don't assume a Tailwind breakpoint "just handles it."

## Known limitations / possible next steps

- Single local user, no auth, no multi-device sync.
- In-memory job tracking means a dev-server restart orphans any node that was
  mid-generation (it stays stuck at `generating`; safe to Stop + Regenerate
  it).
- No export, and only one browser tab is really meant to be open against a
  given tree at a time (each tab gets its own SSE connections, but there's
  no cross-tab sync of local state beyond what a page refresh re-fetches).
- See `future_work.md` for features deliberately deferred rather than
  forgotten (currently: moving an existing folder into another folder).

## Running it

```bash
npm run dev       # http://localhost:3000
```

Requires the `claude` CLI to be installed and authenticated (same as any
normal Claude Code usage) — the app shells out to whatever `claude` resolves
to on `PATH`.
