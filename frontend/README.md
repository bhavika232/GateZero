# GateZero frontend

A React interface for the GateZero gateway: a live homepage and four dashboards that cover
what the backend exposes today.

| Screen | Path | What it shows | Backend calls |
|---|---|---|---|
| Home | `/` | The 3D zero gate and the 11 checkpoints (7 built, 4 planned) | none |
| Connect | `/connect` | Paste an agent API key, or use the simulated gateway | `GET /v1/tools`, `/health` |
| Overview | `/app` | Gateway and database status, allowed/blocked totals, where calls were stopped | `GET /health`, `GET /ready` every 5 s |
| Console | `/app/console` | Send a tool call and see the decision and the checkpoint that made it | `POST /v1/tool-calls` |
| Tools | `/app/tools` | Tools granted to this agent, with their argument rules | `GET /v1/tools` |
| Activity | `/app/activity` | Every call sent from this tab | none (kept in memory) |

Colour means the same thing on every screen: **blue** is in flight or neutral, **green** is
allowed or healthy, **pink** is blocked or broken.

## Run it (PowerShell)

You need Node.js 20 or newer (`node --version`). Get it from <https://nodejs.org> if missing.

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

- **With the backend:** start it in another window from the repo root
  (`uv run uvicorn app.main:create_app --factory --reload`), then paste an agent key on the
  Connect screen.
- **Without the backend:** choose "Use a simulated gateway" on the Connect screen.

`npm run build` writes a production build to `dist/`. Commit `package-lock.json` after the
first `npm install`.

## How it reaches the backend

The browser only talks to the Vite dev server. `vite.config.js` forwards `/api/*` to
`http://127.0.0.1:8000`, so the backend needs no CORS settings in development. For a real
deployment, serve the built files and the API from the same origin behind a reverse proxy,
or set `VITE_API_BASE` and add a strict CORS allowlist to the backend.

## Security choices

- The API key is held in React state only. It is never written to `localStorage`,
  `sessionStorage`, the URL or the console, so a reload forgets it.
- The console sends the request body exactly as typed. That is what lets it send broken
  JSON, forged fields and oversized bodies to prove the gateway refuses them.
- Activity is this tab's memory of what the gateway answered. It is **not** the audit log.
  The audit log is in PostgreSQL, and reading it here needs the planned
  `GET /v1/audit-events` endpoint.
- Text from the gateway is rendered as text, never as HTML.

## Simulated gateway

`src/lib/simulator.js` copies the gateway's rules, status codes and error format into the
browser so the interface can be explored without the backend. Nothing in it is authenticated,
executed or audited, and the dashboards show a "Simulated gateway" notice while it is active.
If you change a rule in the backend, change it here too.

## Effects and React Bits

The effect components in `src/components/bits/` were written for this project in the style of
[React Bits](https://reactbits.dev), because the React Bits source could not be downloaded
when this was built. They are not the React Bits originals.

| File | Used for | React Bits equivalent |
|---|---|---|
| `DecryptedText.jsx` | Hero headline, console verdict | Text Animations → Decrypted Text |
| `CountUp.jsx` | Overview totals | Text Animations → Count Up (`value` here is its `to`) |
| `ShinyText.jsx` | Waiting states | Text Animations → Shiny Text |
| `SpotlightCard.jsx` | Overview tiles, tool cards | Components → Spotlight Card |

To use an original: open its page on reactbits.dev, choose the JavaScript + CSS variant, copy
the code (or run the install command shown there) into `src/components/bits/`, install any
dependency the page lists, and adjust the props where they differ.

The 3D zero (`src/components/ZeroGate.jsx`) is a small hand-written canvas renderer: rotate
each point, project it with perspective, draw with additive blending. The file explains each
step. It could be replaced with three.js later without touching anything else.

## Layout

```
src/
  main.jsx, App.jsx        entry point and routes
  state/GatewayContext.jsx connection, tools, health, session log
  lib/
    api.js                 client for the real gateway
    simulator.js           in-browser stand-in
    pipeline.js            the 11 checkpoints and which reason code belongs to which
    records.js             gateway response -> one display record
    schema.js              JSON Schema helpers for tool arguments
  components/
    ZeroGate.jsx           the 3D scene
    PipelineTrack.jsx      checkpoint track (homepage and console)
    AppShell.jsx           dashboard frame
    bits/                  effect components
  pages/                   one file per screen
  styles/                  base.css (tokens, shared), home.css, app.css
```
