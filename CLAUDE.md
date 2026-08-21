@AGENTS.md

# Questions in a Tree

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

You can have multiple independent root questions ("+ New question" starts a new
tree), and any number of nodes can be generating at once — asking a follow-up,
or starting a new tree, does not block or interrupt anything else that's still
in flight. That's the point of the SSE + background-job architecture described
below.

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

- **Next.js (App Router, TypeScript)** — one codebase, one dev server. API
  routes both handle CRUD on the tree and stream subprocess output back to the
  browser.
- **SQLite** (`better-sqlite3`, `data/tree.db`, gitignored) — one `nodes`
  table: `id, parent_id, level, question, highlighted_text, answer, status,
  error_message, started_at, created_at, updated_at`. `status` is one of
  `pending | generating | done | error | stopped`. Deleting a node cascades to
  its descendants (`ON DELETE CASCADE`, `PRAGMA foreign_keys = ON`).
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
  - `POST /api/nodes/[id]/stop`, `/edit`, `/regenerate`
- **Frontend** (`src/context/TreeContext.tsx` + `src/components/`) — one
  context holds all nodes client-side and owns the `EventSource` per
  in-flight node. `TreeCanvas.tsx` renders the tree with `@xyflow/react` +
  `dagre` auto-layout; `DetailPanel.tsx` renders the selected node's full
  answer, handles text-selection → "Ask about this", and hosts
  Stop/Edit/Regenerate/Delete.

## Known limitations / things not built

- Single local user, no auth, no multi-device sync.
- In-memory job tracking means a dev-server restart orphans any node that was
  mid-generation (it stays stuck at `generating`; safe to Stop + Regenerate
  it).
- No search/filter across a large tree yet, no export.

## Running it

```bash
npm run dev       # http://localhost:3000
```

Requires the `claude` CLI to be installed and authenticated (same as any
normal Claude Code usage) — the app shells out to whatever `claude` resolves
to on `PATH`.
