# ShowZo AGENTS.md

_Last updated: 2026-07-22 — Skill layer added_

## What is ShowZo

Agentic walkthrough video generator. Input a URL + scenario, get a produced product walkthrough video with narration, cursor effects, and transitions.

## Architecture

```
┌─────────────────────────────────────┐
│  Web UI (React + Vite)              │
│  Input → Plan → Record → Preview    │
└──────────┬──────────────────────────┘
           │ POST /api/plan, /api/record
           │ GET  /api/session/:id
           ▼
┌─────────────────────────────────────┐
│  API Server (Hono + Bun)            │
│  Plan generation (Zo /ask)          │
│  Recording orchestrator             │
│  Video assembly (ffmpeg)            │
└──────────┬──────────────────────────┘
           │
     ┌─────┴─────┐
     ▼           ▼
┌─────────┐ ┌─────────┐
│agent-   │ │ ffmpeg  │
│browser  │ │ Video   │
│Screens  │ │ assy    │
│hots     │ │ + audio │
└─────────┘ └─────────┘

## Skill Layer (Ask Zo Integration)

ShowZo pipeline is also available as a skill at `Skills/showzo-video/`:

  bun run Skills/showzo-video/scripts/create-video.ts \
    --url <url> --scenario "<desc>" --output <path>

Returns: path to produced MP4 + session workspace for debugging.

Usage in conversation: "create a walkthrough video of <url> showing <scenario>"
Zo will invoke the skill script above with the provided parameters.
```

## Directory Layout

- `server.ts` — Hono API server (routes + recording orchestrator)
- `src/showzo/` — Web UI components and pipeline modules
  - `src/showzo/App.tsx` — Main React component (form → plan → record → preview)
  - `src/showzo/api/plan.mjs` — LLM plan generator (Zo /ask)
  - `src/showzo/pipeline/` — TypeScript recording pipeline modules
    - `types.ts` — Plan, Session, Step types
    - `runner.ts` — Agent-browser execution runner
    - `record.ts` — Screen recording, narration, assembly
- `tests/` — Unit tests for pipeline modules
- `docs/ARCHITECTURE.md` — Detailed architecture with competitive analysis

## Key Commands

```bash
# Dev server
bun run dev

# Production build + run
bun run prod

# Type check only
bunx tsc --noEmit

# Tests
bun test

# Skill CLI (Ask Zo integration)
bun run Skills/showzo-video/scripts/create-video.ts --help
```

## Competitive Advantage

Unlike SaaS walkthrough tools (Trupeer, StoryX, Demostack):
- **Open source + self-hosted** — runs on Zo Computer
- **AI scene generation** — LLM generates step-by-step plans from natural language
- **Real browser recording** — not a mockup builder
- **Agentic** — browser automation executes the walkthrough autonomously
- **Skill layer** — callable from natural language via Ask Zo

## Pipeline Workflow

1. User inputs URL + scenario → POST /api/plan
2. LLM generates structured plan (steps with actions, selectors, narration)
3. User reviews plan → POST /api/record
4. Agent-browser opens URL, executes steps (click, type, scroll, etc.)
5. Screenshots captured at each step
6. Edge TTS generates narration audio per step
7. FFmpeg assembles screenshots + audio → final video
8. User previews and downloads video

Same pipeline is callable via the skill CLI directly, bypassing the web UI.

## Active Issues

- #12 — Screenshot-snapshot fallback mode (for when pages can't be navigated)
- #19 — Record dogfood demo video (ShowZo recording itself)
- #20 — Hackathon submission writeup

## Pages

| Route | Component | Description |
|-------|-----------|-------------|
| `/showzo` | `ShowZoPage` → `ShowZoApp` | Main app — input URL + scenario, generate plan, record |
| `/showzo/videos` | `ShowZoVideosPage` | Gallery of completed walkthroughs, download/preview |
| `/showzo/docs` | `ShowZoDocsPage` | Architecture, API reference, usage guide |

**Note:** `ShowZoApp` no longer has its own header/nav — site chrome (title + nav links) lives in `ShowZoPageLayout` in `src/pages/showzo.tsx`.
