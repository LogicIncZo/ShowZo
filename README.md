# ShowZo — Agentic Walkthrough Video Generator

ShowZo turns a **URL + natural-language scenario** into a produced walkthrough video: AI plans the steps, a real browser executes them, screenshots are narrated by TTS, and ffmpeg assembles the final MP4.

**Repo:** https://github.com/LogicIncZo/ShowZo (formerly CCAgentOrg/ShowZo)  
**Built on:** [Zo Computer](https://zocomputer.com) — Bun + Hono API server, React + Vite UI, agent-browser, ffmpeg, Edge TTS

## How it works

1. User enters a URL and scenario (or calls the skill CLI) → `POST /api/plan`
2. An LLM (Zo `/ask`) generates a structured step plan with actions, selectors and narration
3. User reviews the plan → `POST /api/record`
4. `agent-browser` opens the URL and executes each step (click, type, scroll, hover, etc.)
5. Screenshots are captured per step; Edge TTS generates narration audio
6. ffmpeg assembles screenshots + audio + transitions into an MP4
7. User previews/downloads the video

The same pipeline is available as the Zo skill `Skills/showzo-video/` (`scripts/create-video.ts`), callable from natural language and bypassing the web UI.

## App routes

| Route | Purpose |
|---|---|
| `/showzo` | Main app — URL + scenario → plan → record → preview |
| `/showzo/videos` | Gallery of completed walkthroughs (preview/download) |
| `/showzo/docs` | Architecture, API reference and usage guide |
| `POST /api/plan` | Generate a walkthrough plan |
| `POST /api/suggest-idea` | Suggest a scenario from a URL |
| `POST /api/record` | Execute plan and record |
| `GET /api/session/:id` | Session status |
| `GET /api/session/:id/video` | Final video |
| `GET /api/session/:id/screenshots/:filename` | Step screenshots |
| `GET /api/sessions` | List sessions |
| `GET /api/health` | Health check |

## Repository layout

```
server.ts               Hono + Vite middleware server and API routes
src/
  showzo/App.tsx        main walkthrough app UI
  showzo/api/           LLM plan client/generator
  showzo/components/    URL form, progress, spinners
  showzo/pipeline/      orchestrator, runner (agent-browser), record (TTS/ffmpeg),
                        slop-detector, types
  pages/                site shell (/showzo, /showzo/videos, /showzo/docs)
  components/kit/       shared UI kit
tests/                  pipeline unit tests (assemble, record, types) + verify
scripts/                cursor/intro/outro generation helpers
docs/ARCHITECTURE.md    detailed architecture and design notes
plan*.json, plans/      sample and stored walkthrough plans
zosite.json             Zo site configuration
```

## Commands

```sh
bun install
bun run build          # production Vite build
bunx tsc --noEmit      # type check
bun test               # pipeline tests
```

On Zo, the system manages the dev/prod server process; do not start or restart it manually. For standalone local runs use the `package.json` scripts (`dev`, `build`, `prod`).

## Environment

The plan generator calls Zo's `/ask` API through `backend-lib/zo-api.ts`; configure the Zo token/URL in the environment used by the server (see `AGENTS.md` and `docs/ARCHITECTURE.md`). Agent-browser and ffmpeg must be available on the host.

## Status and contributing

See `AGENTS.md` for current architecture notes and `SUBMISSION.md` for the original hackathon write-up (the repo URL in that historical document points to the former CCAgentOrg org). Issues and PRs welcome.
