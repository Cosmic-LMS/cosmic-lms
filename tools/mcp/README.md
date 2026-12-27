# Cosmic LMS MCP server

Read-only [MCP](https://modelcontextprotocol.io) server that exposes a Cosmic LMS
course library to AI assistants (Claude Code, Claude Desktop, or any MCP client).

Instead of handing the model raw SQL rows, it renders lessons as Markdown —
content blocks in curriculum order, quizzes with their answer keys, linked
practice projects, and video transcripts. The model gets material it can read,
quote and reason about directly.

## Tools

| Tool | What it returns |
|---|---|
| `list_courses` | All courses with module and lesson counts |
| `list_lessons` | Lessons of a course in curriculum order, grouped by module, flagged for video/transcript |
| `get_lesson` | A whole lesson rendered as Markdown, optionally with its transcript |
| `get_transcript` | The spoken transcript of a lesson video, plain or timestamped |
| `search_text` | Literal substring search across content and transcripts |
| `search_semantic` | Meaning-based search over the pgvector index (requires the AI module) |
| `get_project` | A practice assignment: brief, acceptance criteria, thresholds |

## Setup

```bash
cd tools/mcp
bun install
cp .env.example .env      # then fill in DATABASE_URL
bun run src/index.ts --check
```

`--check` connects, reports what it can see, and exits — run it before wiring up
a client, so configuration problems surface as plain text rather than as a
client that silently fails to start.

Register it with Claude Code:

```bash
claude mcp add cosmic-lms --scope user -- bun run /absolute/path/to/tools/mcp/src/index.ts
```

For Claude Desktop, add the same command to `claude_desktop_config.json` under
`mcpServers`. A user-scoped server is also reachable from cloud sessions
(claude.ai), which proxy to the local process.

To offer the server to everyone working in this repo instead, put it in a
committed `.mcp.json` at the repo root — each user still has to approve it, and
credentials stay in the gitignored `.env`.

## Access model

The server is **read-only by construction and by enforcement**:

- there are no write tools — nothing in the API can mutate data;
- every connection sets `default_transaction_read_only=on` at startup, so even a
  malformed query cannot write. `--check` reports whether the pin took effect
  (a connection pooler in transaction mode can drop it).

Point it at a role with `SELECT` only anyway — defence in depth, and the
`.env.example` has the `GRANT` statements. Do not give it a superuser DSN.

Note that rendered lessons **include quiz answers, acceptance criteria and
grader-facing explanations**. This is an authoring tool, meant for people who
already own the content; it is not safe to expose to students.

Multi-tenant installs can scope every query to one tenant with
`COSMIC_TENANT_ID`.

## Connecting to a remote database

Production databases usually are not reachable directly. Set `COSMIC_SSH_*` and
the server opens its own `ssh -L` forward on startup and closes it on exit. If
the local port is already forwarded — you keep a tunnel of your own open — it
attaches to that one and leaves it running.

## Semantic search

`search_semantic` queries `content_chunks`, the pgvector index built by the AI
module's indexer, which covers transcripts as well as lesson text. It needs:

- the `content_chunks` table to exist and be populated, and
- `AI_API_KEY` set to the **same embedding model and dimension** the index was
  built with — a mismatch returns confident nonsense.

Without either, the tool reports itself unavailable and `search_text` still
works. Everything else runs against a plain Cosmic LMS database with no AI
module installed.
