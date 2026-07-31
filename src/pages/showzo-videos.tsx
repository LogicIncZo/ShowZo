import { useState, useEffect } from "react";
import { Link } from "react-router-dom";

function relativeTime(ms: number): string {
  const seconds = Math.floor((Date.now() - ms) / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

interface SessionSummary {
  id: string;
  url: string;
  status: string;
  currentStep: number;
  totalSteps: number;
  elapsedMs: number;
  createdAt: number;
  hasVideo: boolean;
}

export default function ShowZoVideosPage() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "complete" | "failed">("all");

  useEffect(() => {
    fetch("/api/sessions")
      .then((r) => r.json())
      .then((data) => {
        setSessions(data.sessions || []);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const filtered = sessions.filter((s) => {
    if (filter === "complete") return s.status === "complete" && s.hasVideo;
    if (filter === "failed") return s.status === "failed";
    return true;
  });

  const statusColor: Record<string, string> = {
    complete: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300",
    failed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300",
    recording: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
    assembling: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
    queued: "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
  };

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
            <Link to="/showzo/videos" className="font-medium text-indigo-600 dark:text-indigo-400">Videos</Link>
            <Link to="/showzo/docs" className="text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 transition-colors">Docs</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h2 className="text-2xl font-bold">Recorded Videos</h2>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              {filtered.length} session{filtered.length !== 1 ? "s" : ""}
            </p>
          </div>
          <div className="flex gap-2">
            {(["all", "complete", "failed"] as const).map((f) => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  filter === f
                    ? "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300"
                    : "border border-zinc-300 dark:border-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800"
                }`}
              >
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="size-8 animate-spin rounded-full border-4 border-zinc-200 border-t-indigo-600 dark:border-zinc-700 dark:border-t-indigo-400" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-lg border border-dashed border-zinc-300 dark:border-zinc-700 py-20 text-center">
            <p className="text-zinc-500 dark:text-zinc-400">
              {filter === "complete" ? "No completed videos yet." : "No sessions yet."}
            </p>
            <Link to="/showzo" className="mt-3 inline-block text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400">
              Generate your first walkthrough →
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {filtered.map((s) => (
              <div
                key={s.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 hover:shadow-sm transition-shadow"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor[s.status] || statusColor.queued}`}>
                    {s.status}
                  </span>
                  {s.hasVideo && (
                    <a
                      href={`/api/session/${s.id}/video`}
                      className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
                    >
                      <svg className="size-3.5" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5M16.5 12L12 16.5m0 0L7.5 12m4.5 4.5V3" />
                      </svg>
                      Download
                    </a>
                  )}
                </div>
                <p className="mb-1 text-sm font-medium truncate">{s.url.replace(/^https?:\/\//, "")}</p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  {s.totalSteps} step{s.totalSteps !== 1 ? "s" : ""}
                  {s.createdAt && (
                    <>
                      {" · "}
                      {relativeTime(s.createdAt)}
                    </>
                  )}
                </p>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
