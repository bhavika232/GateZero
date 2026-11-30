# GateZero

**A zero-trust security gateway between AI agents and the tools they call.**

AI agents are increasingly given tools: functions that read files, query databases or call
APIs. An agent that is manipulated through prompt injection, or that simply makes a mistake,
can call a tool it should never touch, with arguments it should never send. GateZero puts a
checkpoint in that path. The agent never calls a tool directly: it asks GateZero, which
authenticates it, checks its permissions, validates the request, records the decision in
PostgreSQL, and only then runs the tool.

![GateZero homepage](docs/screenshots/gatezero-home.png)

> **Status: MVP in active development.** GateZero is currently a generic HTTP tool-call
> gateway. It is **not** an MCP proxy yet; MCP support is on the roadmap. Run it on
> localhost only until rate limiting lands (see [Known limitations](#known-limitations)).

---

## Contents

- [Features](#features)
- [How it works](#how-it-works)
- [Security design](#security-design)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Using the API](#using-the-api)
- [The dashboard](#the-dashboard)
- [Audit log](#audit-log)
- [Testing](#testing)
- [Project structure](#project-structure)
- [Known limitations](#known-limitations)
- [Roadmap](#roadmap)

---

## Features

| Control | Status |
|---|---|
| Per-agent API keys: HMAC-SHA256 with a server-side pepper, constant-time comparison | ✅ Built |
| Server-controlled tool registry: tools live in code, never registered by callers | ✅ Built |
| Default-deny authorization against each agent's explicit allowlist | ✅ Built |
| Request size cap, enforced on the streamed byte count, not just `Content-Length` | ✅ Built |
| Strict schemas for requests and tool arguments: no unknown fields, no type coercion | ✅ Built |
| Fail-closed audit log in PostgreSQL: a call that can't be recorded doesn't run | ✅ Built |
| Auditing of failed authentication, denials and execution errors | ✅ Built |
| Admin CLI for agents, keys and grants (no HTTP endpoint can change permissions) | ✅ Built |
| React dashboard: live homepage, console, overview, tools and activity views | ✅ Built |
| Sandboxed `read_file` tool with path containment and symlink checks | 🔜 Planned |
| Secret scanning of outbound tool arguments | 🔜 Planned |
| Rate limiting per agent and per tool | 🔜 Planned |
| Prompt-injection detection on tool output | 🔜 Planned |
| `GET /v1/audit-events` for reading the audit log | 🔜 Planned |
| MCP protocol support | 🔜 Planned |

---

## How it works

```mermaid
flowchart LR
    A[AI agent / client] -- "POST /v1/tool-calls<br/>Bearer gz_…" --> G
    subgraph G[GateZero gateway]
        direction TB
        S1[Authenticate key] --> S2[Size cap]
        S2 --> S3[Validate envelope]
        S3 --> S4[Allowlist check]
        S4 --> S5[Validate arguments]
        S5 --> S6[Audit: allow / pending]
        S6 --> S7[Run registered handler]
        S7 --> S8[Audit: executed / error]
    end
    G -- decision + outcome --> DB[(PostgreSQL)]
    S7 --> T[Tool handler]
    D[React dashboard] -- "/api → :8000" --> G
```

Every call to `POST /v1/tool-calls` goes through the same ordered lifecycle
([`app/services/gateway_service.py`](app/services/gateway_service.py)):

1. **Authenticate.** The API key is the only source of identity. Nothing in the request body
   can change who the caller is.
2. **Read the body with a hard cap.** This happens only after authentication, so
   unauthenticated clients can't make the server buffer anything.
3. **Validate the envelope.** The body must be exactly `{tool, arguments}`. Extra fields such
   as a forged `agent_id` are rejected, not ignored.
4. **Authorize.** The tool must exist in the server registry *and* be granted to this agent.
5. **Validate arguments** against the tool's strict schema.
6. **Audit, phase 1.** Record `allow / pending`. If this write fails, stop with `503`: the
   tool never runs.
7. **Execute** the handler registered in server code.
8. **Audit, phase 2.** Update the same row to `executed` or `execution_error`.
9. **Respond** with the output, request ID and audit event ID.

A request refused at steps 1–5 gets a structured error and a `deny` audit row. If writing that
row fails, the request is **still denied**: a logging failure can never turn a "no" into a "yes".

---

## Security design

**Identity comes from the key, never from the request.** Keys have the form
`gz_<prefix>_<secret>` with 256 bits of randomness. Only `HMAC-SHA256(pepper, key)` is stored.
The pepper lives in the environment, not the database, so a stolen database dump can't be used
to test guessed keys. Comparison uses `hmac.compare_digest`, and unknown prefixes still run a
comparison against a dummy hash, so timing doesn't reveal which keys exist.

> **Why not bcrypt or Argon2?** Slow hashes protect low-entropy *human* passwords from offline
> guessing. Random 256-bit keys can't be guessed regardless of hash speed, so a slow hash would
> only add latency to every call.

**Tools live in code; permissions live in the database.** There is no `tools` table. A grant row
can only name a tool, never create one, and every name is re-checked against the in-code
registry on each call. Callers send a tool *name* only: never a module path, function, command
or URL.

**Denials don't leak information.**
- Callers see `TOOL_NOT_PERMITTED` whether a tool doesn't exist or wasn't granted, so agents
  can't probe the registry.
- Authentication failures are reported only as `AUTH_MISSING` or `AUTH_INVALID`.
- Validation errors name the failing field but never echo its value back.

The audit log keeps the precise reason in each case.

**Nothing executes unless it was recorded** (the two-phase audit above). The database enforces
consistency too: CHECK constraints reject unknown reason codes and any row claiming a denied call
was executed.

**Sensitive data stays out of logs.** API keys, request bodies, argument values and tool output
are never stored. Failed-auth rows keep only a short SHA-256 fingerprint of the key prefix.
SQLAlchemy runs with `hide_parameters=True`.

**Other hardening:**
- Request IDs are generated by the server; client-supplied `X-Request-ID` headers are ignored.
- `/docs` and `/openapi.json` are disabled when `GATEZERO_ENVIRONMENT=production`.
- The dashboard keeps the API key in memory only: never in `localStorage`, the URL or the console.

---

## Tech stack

| Layer | Tools |
|---|---|
| API | Python 3.12, FastAPI, Uvicorn, Pydantic v2, pydantic-settings |
| Database | PostgreSQL 15+, SQLAlchemy 2.0 (sync), psycopg 3, Alembic |
| Crypto | Python standard library: `secrets`, `hmac`, `hashlib` |
| Quality | pytest, HTTPX (FastAPI `TestClient`), Ruff (with bandit-style `S` security rules) |
| Packaging | uv (`pyproject.toml` + `uv.lock`) |
| Frontend | React 18, React Router 6, Vite 5, Canvas 2D for the animated gate |

No paid APIs, cloud services or external model calls.

---

## Getting started

### Prerequisites

- [uv](https://docs.astral.sh/uv/) (installs Python 3.12 for you)
- [PostgreSQL](https://www.postgresql.org/download/) 15 or newer, with `psql` on your `PATH`
- [Node.js](https://nodejs.org/) 20 or newer (for the dashboard only)

Commands below are for **Windows PowerShell**. On macOS or Linux they are the same except
where noted.

### 1. Install dependencies

```powershell
git clone https://github.com/<your-username>/gatezero.git
cd gatezero
uv sync
```

### 2. Create the databases

```powershell
psql -U postgres
```

```sql
CREATE ROLE gatezero_app WITH LOGIN PASSWORD 'choose-a-strong-password';
CREATE DATABASE gatezero OWNER gatezero_app;
CREATE DATABASE gatezero_test OWNER gatezero_app;
\q
```

`gatezero_test` is wiped by the test suite. Never point it at real data.

### 3. Configure

```powershell
Copy-Item .env.example .env          # macOS/Linux: cp .env.example .env
uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Edit `.env`:
- Put your database password into `GATEZERO_DATABASE_URL` and `GATEZERO_TEST_DATABASE_URL`.
- Set `GATEZERO_API_KEY_PEPPER` to the random value you just printed.

`.env` is git-ignored. Never commit it.

### 4. Create the tables

```powershell
uv run alembic upgrade head
```

### 5. Create an agent and issue a key

```powershell
uv run python -m app.cli create-agent demo-agent
uv run python -m app.cli grant demo-agent echo
uv run python -m app.cli issue-key demo-agent
```

The key (`gz_…`) is printed **once**. Copy it now; only its hash is stored.

Other CLI commands: `revoke-key <prefix>`, `list-agents`, and `create-agent <name> --role auditor`.

### 6. Run the gateway

```powershell
uv run uvicorn app.main:create_app --factory --reload
```

Interactive API docs: <http://127.0.0.1:8000/docs>

### 7. Run the dashboard (optional)

In a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>, choose **Open the console**, and paste your agent key. The Vite
dev server forwards `/api/*` to the gateway on port 8000, so no CORS setup is needed in
development.

---

## Using the API

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /health` | None | Process is running |
| `GET /ready` | None | Database is reachable (returns only up/down) |
| `GET /v1/tools` | Agent key | Tools granted to *this* agent, with argument schemas |
| `POST /v1/tool-calls` | Agent key | Submit a tool call through the gateway |

### An allowed call

```powershell
$key  = "gz_your_key_here"
$body = @{ tool = "echo"; arguments = @{ text = "hello gateway" } } | ConvertTo-Json
Invoke-RestMethod -Method Post -Uri http://127.0.0.1:8000/v1/tool-calls `
  -Headers @{ Authorization = "Bearer $key" } -ContentType "application/json" -Body $body
```

```json
{
  "request_id": "6b1f0c2e-…",
  "audit_event_id": "c2a4d9b1-…",
  "tool": "echo",
  "status": "executed",
  "output": "hello gateway"
}
```

### A denied call

Every error uses the same envelope:

```json
{
  "error": {
    "code": "TOOL_NOT_PERMITTED",
    "message": "This agent is not permitted to call that tool.",
    "request_id": "1a026e78-…"
  }
}
```

| Status | Code | Meaning |
|---|---|---|
| 400 | `REQUEST_MALFORMED` | Invalid JSON, wrong shape, or unexpected fields |
| 401 | `AUTH_MISSING` / `AUTH_INVALID` | No key, or the key was rejected |
| 403 | `TOOL_NOT_PERMITTED` | Tool unknown or not granted (deliberately indistinguishable) |
| 403 | `AUTH_WRONG_ROLE` | Identity isn't allowed to call tools (e.g. an auditor) |
| 413 | `REQUEST_TOO_LARGE` | Body exceeds `GATEZERO_MAX_REQUEST_BYTES` |
| 422 | `ARGS_INVALID` | Arguments failed the tool's schema |
| 502 | `TOOL_EXECUTION_FAILED` | The tool raised an error (audited) |
| 503 | `AUDIT_UNAVAILABLE` | The decision couldn't be recorded, so the tool did **not** run |

Every response carries an `X-Request-ID` header. Use it to find the matching audit row.

### Demo tools

| Tool | Arguments | Returns |
|---|---|---|
| `echo` | `text`: string, 1–1,000 chars | The text unchanged |
| `word_count` | `text`: string, 1–10,000 chars | Number of whitespace-separated words |

---

## The dashboard

The React frontend in [`frontend/`](frontend/README.md) has five views:

- **Home.** An animated 3D "zero" gate (decorative, not live traffic) and the gateway's 11
  checkpoints, showing which are built and which are planned.
- **Console.** Send real calls, or one-click attacks such as a forged agent ID, an ungranted
  tool, an oversized body or broken JSON. See which checkpoint stopped each one.
- **Overview.** Live gateway and database health, allowed/blocked counts, and which checkpoints
  stop the most calls.
- **Tools.** The current agent's granted tools and their argument rules.
- **Activity.** Calls sent from the current browser tab.

![Console](docs/screenshots/gatezero-console.png)
![Overview](docs/screenshots/gatezero-overview.png)

> The Activity view shows this tab's session only, not the PostgreSQL audit log. Reading the
> audit log from the dashboard requires the planned `GET /v1/audit-events` endpoint.
>
> A **simulated gateway** mode lets you explore the dashboard without the backend. It is clearly
> labelled in the UI, and nothing in it is authenticated, executed or audited.

---

## Audit log

| Situation | Rows | `agent_id` | Decision → outcome |
|---|---|---|---|
| Missing, invalid or revoked key | 1 | `NULL` | `deny` → `denied` |
| Valid key, but agent disabled or wrong role | 1 | set | `deny` → `denied` |
| Too large, malformed, not permitted, bad arguments | 1 | set | `deny` → `denied` |
| Allowed call | 1, inserted then updated | set | `allow` → `pending` → `executed` / `execution_error` |

A row stuck in `pending` means the tool ran but its outcome couldn't be recorded. It is worth
alerting on.

Until the audit endpoint exists, query the log directly:

```powershell
psql -U gatezero_app -d gatezero -c "SELECT created_at, tool_name, decision, outcome, reason_code FROM audit_events ORDER BY created_at DESC LIMIT 20;"
```

---

## Testing

```powershell
uv run pytest                  # everything
uv run pytest tests/unit       # pure logic, no database
uv run ruff check .
uv run ruff format --check .
```

- **`tests/unit/`** covers key generation and verification, default-deny decisions, argument
  schemas, the tool registry, and envelope validation, including identity-spoofing attempts.
- **`tests/integration/`** runs the real app against `gatezero_test`:
  - auth failures and how they are audited
  - allowlist enforcement
  - size limits, including chunked uploads with no `Content-Length`
  - execution errors
  - fail-closed behaviour when the audit write fails
  - checks that no secret values reach the audit table

  The schema is rebuilt through the real Alembic migrations on every run.

Integration tests are **skipped**, and reported as skipped, when `GATEZERO_TEST_DATABASE_URL`
isn't set. The run aborts if the test database name doesn't end in `_test`.

---

## Project structure

```
app/
  main.py                  App factory, error handling, routing
  config.py                Typed settings from environment / .env
  cli.py                   Admin CLI: agents, keys, grants
  api/                     HTTP layer: dependencies, middleware, routes
  services/
    gateway_service.py     The full request lifecycle, step by step
  core/                    Security logic (no HTTP code)
    api_keys.py            Key format, hashing, verification
    auth.py                Key → trusted identity
    policy_engine.py       Default-deny authorization
    argument_validator.py  Schema validation and error sanitising
    audit_service.py       Sole writer of audit records
    errors.py              Reason codes, stages, outcomes
  tools/                   Tool registry and handlers
  models/                  SQLAlchemy models
  schemas/                 Request/response models
  db/                      Engine and session setup
alembic/                   Database migrations
tests/
  unit/                    No database required
  integration/             Real app + real test database
frontend/                  React dashboard (see frontend/README.md)
docs/screenshots/          Images used in this README
```

---

## Known limitations

- **No rate limiting yet.** Failed authentication is audited, so an unauthenticated client could
  flood the audit table. Keep the gateway on localhost until rate limiting is implemented.
- **Tools run in-process**, with no timeout or resource isolation.
- **No secret scanning or output-injection detection yet.** Placeholder modules describe the
  planned design but are not wired in.
- **Single process.** The planned in-memory rate limiter won't be shared across workers.
- **Not production-hardened.** A real deployment would also need:
  - TLS termination
  - key rotation tooling
  - a secrets manager for the pepper
  - log retention and alerting
  - possibly integration with an identity provider

---

## Roadmap

1. `read_file` tool with path containment, real-path resolution and symlink protection
2. Secret scanner for outbound arguments (configurable rules; only rule names are stored)
3. Sliding-window rate limiting per agent, per tool, and per IP for failed auth
4. Prompt-injection detection on tool output, with configurable block or quarantine policy
5. `GET /v1/audit-events` with pagination and per-agent isolation, wired into the dashboard
6. Threat model document
7. MCP protocol support

---

## Author

Built by **Bhavika Khanna**, B.Tech CSE (Cybersecurity), Manipal Institute of Technology, Bengaluru.

<!-- Add a LICENSE file (e.g. MIT) and link it here before publishing. -->
