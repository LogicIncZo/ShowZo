import { Link } from "react-router-dom";

export default function ShowZoDocsPage() {
  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Shared header */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Link to="/showzo" className="flex items-center gap-3 hover:opacity-80 transition-opacity">
              <span className="flex size-9 items-center justify-center rounded-lg bg-indigo-600 text-sm font-bold text-white">SZ</span>
              <div>
                <h1 className="text-lg font-semibold">ShowZo</h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Agentic walkthrough video generator</p>
              </div>
            </Link>
          </div>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/showzo" className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors">Generator</Link>
            <Link to="/showzo/videos" className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors">Videos</Link>
            <Link to="/showzo/docs" className="font-medium text-indigo-600 dark:text-indigo-400">Docs</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="text-3xl font-bold mb-2">ShowZo Documentation</h1>
        <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-10">
          Agentic walkthrough video generator — open source, self-hosted, AI-driven.
        </p>

        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-3">What is ShowZo?</h2>
          <div className="prose prose-zinc dark:prose-invert prose-sm max-w-none">
            <p>
              ShowZo is an agentic walkthrough video generator that runs on your Zo Computer.
              Give it a URL and describe a scenario, and it will autonomously drive a real browser
              through the steps, capture screenshots, generate AI narration, and assemble a
              produced video with transitions — all without screen recording software or manual editing.
            </p>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-3">How It Works</h2>
          <div className="space-y-4">
            {[
              { step: "1", title: "Describe your scenario", desc: "Paste a URL and describe what you want to demonstrate — e.g. \"Log in and create a new project from the dashboard.\"" },
              { step: "2", title: "AI generates a plan", desc: "ShowZo's LLM converts your description into a structured plan: a sequence of browser actions (click, type, scroll, wait) with matching narration for each step." },
              { step: "3", title: "Review and approve", desc: "You see the plan as a checklist. Each step shows the action, target element, and the narration that will be spoken. Approve when ready." },
              { step: "4", title: "Browser automation executes", desc: "ShowZo drives agent-browser through each step — navigating, clicking, typing, scrolling — taking a screenshot at every step." },
              { step: "5", title: "AI narration generated", desc: "Edge TTS converts each step's narration text into natural-sounding speech audio." },
              { step: "6", title: "Video assembly", desc: "FFmpeg combines screenshots with narration audio into a final MP4 video with proper timing and transitions." },
            ].map((item) => (
              <div key={item.step} className="flex gap-4">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 dark:bg-indigo-900/40 text-xs font-bold text-indigo-700 dark:text-indigo-300">
                  {item.step}
                </span>
                <div>
                  <h3 className="font-medium text-sm">{item.title}</h3>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 mt-0.5">{item.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-3">Architecture</h2>
          <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5">
            <pre className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400 font-mono">
{`┌────────────────────────────────────┐
│  Web UI (React + Vite)              │
│  Input → Plan → Record → Preview    │
└──────────┬─────────────────────────┘
           │ POST /api/plan, /api/record
           │ GET  /api/session/:id
           ▼
┌────────────────────────────────────┐
│  API Server (Hono + Bun)            │
│  Plan generation (Zo /ask)          │
│  Recording orchestrator             │
│  Video assembly (ffmpeg)            │
└──────────┬─────────────────────────┘
           │
     ┌─────┴─────┐
     ▼           ▼
┌─────────┐ ┌─────────┐
│agent-   │ │ ffmpeg  │
│browser  │ │ Video   │
│Screens  │ │ assy    │
│hots     │ │ + audio │
└─────────┘ └─────────┘`}
            </pre>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-3">Supported Actions</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-zinc-200 dark:border-zinc-800">
                  <th className="text-left font-medium py-2 pr-4">Action</th>
                  <th className="text-left font-medium py-2 pr-4">Description</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {[
                  ["navigate", "Go to a URL"],
                  ["click", "Click on an element by selector"],
                  ["type", "Type text into an input field"],
                  ["scroll", "Scroll the page by a number of pixels"],
                  ["wait", "Pause for a given duration (ms)"],
                  ["hover", "Hover over an element"],
                  ["press", "Press a keyboard key (e.g. Enter)"],
                  ["screenshot", "Capture a screenshot of the current page"],
                ].map(([action, desc]) => (
                  <tr key={action}>
                    <td className="py-2 pr-4 font-mono text-xs text-indigo-600 dark:text-indigo-400">{action}</td>
                    <td className="py-2 text-zinc-500 dark:text-zinc-400">{desc}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mb-10">
          <h2 className="text-xl font-semibold mb-3">Source Code</h2>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            ShowZo is built as a Zo Site. The full source is in{" "}
            <code className="rounded bg-zinc-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono">showzo/</code>{" "}
            in the workspace. Key files:
          </p>
          <ul className="mt-3 space-y-1 text-sm text-zinc-500 dark:text-zinc-400">
            <li><code className="text-xs font-mono text-zinc-700 dark:text-zinc-300">server.ts</code> — Hono API + pipeline orchestrator</li>
            <li><code className="text-xs font-mono text-zinc-700 dark:text-zinc-300">src/showzo/App.tsx</code> — Main React UI</li>
            <li><code className="text-xs font-mono text-zinc-700 dark:text-zinc-300">src/showzo/pipeline/</code> — Recording pipeline modules</li>
            <li><code className="text-xs font-mono text-zinc-700 dark:text-zinc-300">src/showzo/api/plan.mjs</code> — LLM plan generator</li>
          </ul>
        </section>

        <section>
          <h2 className="text-xl font-semibold mb-3">Limitations</h2>
          <ul className="space-y-2 text-sm text-zinc-500 dark:text-zinc-400">
            <li>• Sessions are stored in-memory with a 2-hour TTL — videos are not persisted permanently</li>
            <li>• agent-browser may fail on sites with aggressive anti-bot protection</li>
            <li>• Concurrent sessions limited to 20</li>
            <li>• Narration uses Edge TTS (English only, en-US-JennyNeural voice)</li>
          </ul>
        </section>
      </main>
    </div>
  );
}
