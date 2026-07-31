import { useState, type FormEvent, type ReactNode } from "react";

interface UrlFormProps {
  onSubmit: (url: string, scenario: string) => Promise<void>;
  initialUrl?: string;
  initialScenario?: string;
}

export default function UrlForm({ onSubmit, initialUrl = "", initialScenario = "" }: UrlFormProps) {
  const [url, setUrl] = useState(initialUrl);
  const [scenario, setScenario] = useState(initialScenario);
  const [loading, setLoading] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function suggestIdea() {
    const cleanUrl = url.trim();
    if (!cleanUrl) return;
    try { new URL(cleanUrl); } catch { return; }
    setSuggesting(true);
    setError(null);
    try {
      const res = await fetch("/api/suggest-idea", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: cleanUrl }),
      });
      const data = await res.json();
      if (data.error) { setError(data.error); return; }
      if (data.suggestion) setScenario(data.suggestion);
    } catch {
      setError("Failed to get idea");
    } finally {
      setSuggesting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    // Trim + validate
    const cleanUrl = url.trim();
    const cleanScenario = scenario.trim();

    if (!cleanUrl) {
      setError("URL is required");
      return;
    }

    try {
      new URL(cleanUrl);
    } catch {
      setError("Invalid URL — enter a full URL starting with https://");
      return;
    }

    if (cleanScenario.length < 10) {
      setError("Describe the walkthrough in at least a few words");
      return;
    }

    setLoading(true);
    try {
      await onSubmit(cleanUrl, cleanScenario);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-5">
      {/* URL field */}
      <div>
        <label htmlFor="url" className="block text-sm font-medium mb-1.5">
          Website URL
        </label>
        <input
          id="url"
          type="url"
          placeholder="https://bankin-report.cashlessconsumer.in"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          disabled={loading}
          className="block w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 font-mono"
        />
        <p className="mt-1 text-xs text-zinc-400">
          The page where the walkthrough starts
        </p>
      </div>

      {/* Suggest Idea button */}
      <div className="flex justify-end -mt-3">
        <button
          type="button"
          onClick={suggestIdea}
          disabled={suggesting || !url.trim()}
          className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 dark:border-zinc-600 bg-white dark:bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {suggesting ? (
            <>
              <Spinner className="size-3" />
              Thinking…
            </>
          ) : (
            <>
              <Lightbulb className="size-3.5" />
              Suggest Idea
            </>
          )}
        </button>
      </div>

      {/* Scenario field */}
      <div>
        <label htmlFor="scenario" className="block text-sm font-medium mb-1.5">
          What to show
        </label>
        <textarea
          id="scenario"
          rows={4}
          placeholder="Navigate through the cookie tracking dashboard, show the domain filter working, then inspect the tracking cookie details for a sample bank..."
          value={scenario}
          onChange={(e) => setScenario(e.target.value)}
          disabled={loading}
          className="block w-full rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-4 py-2.5 text-sm placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50 resize-y"
        />
        <p className="mt-1 text-xs text-zinc-400">
          Describe the flow in natural language — what to click, where to go, what to highlight
        </p>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-900/20 px-4 py-3 text-sm text-red-700 dark:text-red-400">
          {error}
        </div>
      )}

      {/* Submit */}
      <button
        type="submit"
        disabled={loading}
        className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {loading ? (
          <>
            <LoadingDots />
            Generating plan…
          </>
        ) : (
          "Generate Plan"
        )}
      </button>
    </form>
  );
}

/** Inline animated dots — no external dependency */
function LoadingDots() {
  return (
    <span className="inline-flex items-center gap-0.5">
      <span className="size-1.5 animate-bounce rounded-full bg-white [animation-delay:0ms]" />
      <span className="size-1.5 animate-bounce rounded-full bg-white [animation-delay:150ms]" />
      <span className="size-1.5 animate-bounce rounded-full bg-white [animation-delay:300ms]" />
    </span>
  );
}

/** Minimal SVG spinner */
function Spinner({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      className={`animate-spin ${className}`}
      xmlns="http://www.w3.org/2000/svg"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path
        className="opacity-75"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

function Lightbulb({ className = "size-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 006 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
      <path d="M9 18h6" />
      <path d="M10 22h4" />
    </svg>
  );
}
