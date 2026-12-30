# cofiswarm-ui

React front-end (**Brew UI**) for [Cofiswarm](https://keepdevops.github.io/cofiswarm-desktop/): configure a local multi-agent LLM swarm, launch it, and run prompts against streaming orchestration backends.

**Part of Cofiswarm:** https://keepdevops.github.io/cofiswarm-desktop/  
**Author:** Bret Kuhne, Coficube LLC

## What it does

This package is a Create React App SPA (`@keepdevops/cofiswarm-ui`). It is not a Go module; sibling Cofiswarm services provide the APIs it calls.

The default layout is **Brewlate** (`src/layouts/BrewlateLayout.js`):

- **Configure** — pick engine (llama / MLX / vLLM), assign models to agent roles, estimate RAM fit, then **START** / **SHUTDOWN** the swarm via the configure service.
- **Session** — after launch, submit prompts, stream agent replies, follow up / quality-pass, and browse recent history. A Fork control exists on conversation turns, but Brewlate does not wire the fork callback through to App session switching. Session MD/JSON export helpers exist in code but are not mounted in Brewlate.
- **Modes** — C++ dispatch modes (`flat`, `pipeline`, `cascade`, `router`) and Python orchestrate modes (`map_reduce`, `speculative`, `critic_debate`, `tree_of_thought`).
- **Ops panels** — RAG ingest/admin, response cache, GGUF→MLX converter, help, theme picker (including CVD themes), KV/memory pressure badges, per-role token budgets (agents popout).

Dev and Docker nginx both reverse-proxy backend routes (same table):

| Path | Backend (default port) |
|------|-------------------------|
| `/api/*` (catch-all), `/api/mlx/*` | dispatch `:8010` |
| `/api/configure` | configure `:8017` |
| `/api/modes`, `/api/agents` | agent registry `:8012` |
| `/api/pressure` | slot-manager `:8013` |
| `/api/orchestrate` | orchestrate `:8025` |
| `/rag/*` | RAG ingest `:8019` |

A visual layout editor lives under `src/editor/` (grid / freeform / flow) with Jest coverage, but it is **not mounted** from `src/index.js`, so it is not reachable in the running app today.

## How it fits in Cofiswarm

Cofiswarm is a larger local multi-agent stack. This repo is the **UI component** (`role: ui` in the Makefile / standalone layout tests). Go services elsewhere own models, slots, dispatch, and orchestration; this UI talks to them over HTTP (and SSE for streams).

Production packaging is a multi-stage Docker image (`deploy/Dockerfile`): `npm ci` + `npm run build`, then serve `build/` with nginx (`deploy/nginx.conf`) on port 80, proxying to `host.docker.internal` for the backends. `deploy/40-pin-host-ipv4.sh` forces an IPv4 pin for that hostname to avoid intermittent 502s.

Tests keep an XDG-shaped sandbox under `test/standalone/` (`config/`, `share/`, `state/`, plus `opt/` and `run/`). The UI itself does not read those paths at runtime.

## Requirements

- **Node.js** `>= 18` and **npm** `>= 9` (`package.json` `engines`)
- For a useful session (not just the offline Configure screen): reachable Cofiswarm backends on the ports above (or overrides via env)

Verified in this environment: Node `v24.24.0`, npm `10.9.9`.

## Install / build

```bash
npm ci
npm run build
```

`npm ci` runs `postinstall` (applies the `react-scripts` patch via `patch-package`, then `scripts/postinstall.mjs`, which only logs that this UI package downloads no binaries).

`npm run build` produces a production bundle under `build/` (CRA; `homepage` is `.`).

## Usage

Unit tests (CRA / Jest, non-watch):

```bash
CI=true npm test
```

Result verified here: **50** suites, **1107** tests passed.

Standalone layout skeleton check (Makefile target `test`):

```bash
make test
# same as: ./test/scripts/assert-layout.sh ui
```

Dev server (proxies API routes via `src/setupProxy.js`):

```bash
BROWSER=none HOST=127.0.0.1 PORT=3000 npm start
```

Verified here: compiles and serves `http://127.0.0.1:3000/` (HTTP 200). Without backends, proxied `/api/...` calls fail (e.g. 504) — expected.

Without the stack running, the UI stays on Configure / offline. Full prompting, streaming, RAG, and configure START need the sibling services.

`npm publish` is disabled (`prepublishOnly` exits 1). `prepack` calls `npm run stage:dist`, but **that script is not defined** — packing fails.

## Configuration

### Build-time (`REACT_APP_*`)

| Variable | Default | Purpose |
|----------|---------|---------|
| `REACT_APP_API_BASE` | `/api` | Coordinator / dispatch API root (`src/api/base.js`) |
| `REACT_APP_MLX_API_BASE` | `/api/mlx` | MLX compat routes |
| `REACT_APP_RAG_INGEST_BASE` | `/rag` | RAG ingest base |
| `REACT_APP_VERSION` | set from `package.json` version in `start`/`build` scripts | Set in npm scripts; not read by `src/` today |

Dockerfile build args set `REACT_APP_API_BASE=/api` and `REACT_APP_RAG_INGEST_BASE=/rag`.

### Dev proxy (`src/setupProxy.js`)

| Variable | Default |
|----------|---------|
| `COFISWARM_BACKEND_HOST` | `127.0.0.1` |
| `COFISWARM_DISPATCH_PORT` | `8010` |
| `COFISWARM_CONFIGURE_PORT` | `8017` |
| `COFISWARM_AGENT_REGISTRY_PORT` | `8012` |
| `COFISWARM_SLOT_MANAGER_PORT` | `8013` |
| `COFISWARM_ORCH_PORT` | `8025` |
| `COFISWARM_RAG_PORT` | `8019` |

### Browser localStorage

- `swarm-matrix-layout` / `swarm-matrix-theme` (also synced to `?layout=` / `?theme=` query params)
- `swarm.backend` — `llama` or `mlx`
- `rag.top_k` / `rag.min_score`
- Editor keys `smx-custom-layouts` / `smx-flow-configs` only matter if the editor is mounted

## Status / limitations

Honest notes from the current tree:

- **Backends required** for online use; health/agents/modes poll about every 10s when the app is open.
- **Python orchestrate client bug:** `orchestrateApi.js` / `orchestrateApi.stream.js` fetch `${API_BASE}/api/orchestrate...`. With the default `API_BASE=/api`, that becomes `/api/api/orchestrate...`, while nginx and `setupProxy` expose `/api/orchestrate`. History save uses the same double-`/api` pattern. C++ dispatch streaming is unaffected.
- **Layout editor not wired** into the CRA entrypoint; custom layouts are not registered at runtime.
- **Broken header logo path:** `BrewHeader.js` requests `/images/coficube.jpg`; the repo has `public/coficube.png` and `public/images/brew-agent-cup.png` — no `.jpg`.
- **Orphaned UI modules** (code present, not imported into Brewlate): e.g. `ImpactDashboard`, `HistoryDiffPanel`, `MobileNav`, `TemplateManager` / `TemplatePicker`, `SimulationPreview`, `AgentHealthDashboard`, `SessionExportButtons`, `ExportFilterPanel`, `TokenBudgetBar` / `TokenBudgetDashboard`. Related APIs may still be called from hooks that *are* wired (e.g. agent health for submit warnings).
- **`stage:dist` missing** — `prepack` is broken.
- **`prestart`** runs `scripts/ensure-react-scripts-patch.mjs` before the CRA dev server (webpack-dev-server patch for react-scripts 5).
- Docker image build was **not** exercised in this environment (no Docker daemon). The Dockerfile also expects `scripts/` + `patches/` at build time and includes an nginx HEALTHCHECK.

## License

`package.json` declares `"license": "LicenseRef-Coficube-Proprietary"` (author field: Bret Kuhne / Coficube). There is no `LICENSE` file in the repository. No Apache-2.0 `LICENSE` was added, because that would conflict with the existing proprietary declaration.

Copyright 2026 Bret Kuhne, Coficube LLC
