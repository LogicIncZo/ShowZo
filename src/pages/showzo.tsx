/**
 * ShowZo — Agentic Walkthrough Video Generator
 *
 * Embedded page within the Zo Site at /showzo.
 * Wraps the standalone ShowZo app with the site's base styles.
 * The app uses its own theme (zinc-based) independent of the site's theme.json.
 */
import ShowZoApp from "../showzo/App";
import { useLocation } from "react-router-dom";

function NavBar() {
  const location = useLocation();
  const links = [
    { to: "/showzo", label: "Generator" },
    { to: "/showzo/videos", label: "Videos" },
    { to: "/showzo/docs", label: "Docs" },
  ];

  return (
    <nav className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
      <a href="/showzo" className="flex items-center gap-2.5 text-sm font-semibold text-zinc-800 dark:text-zinc-200 no-underline">
        <span className="flex size-7 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white">
          SZ
        </span>
        ShowZo
      </a>
      <div className="flex items-center gap-4 text-sm">
        {links.map((link) => {
          const active = location.pathname === link.to;
          return (
            <a
              key={link.to}
              href={link.to}
              className={`transition-colors no-underline ${
                active
                  ? "text-indigo-600 dark:text-indigo-400 font-medium"
                  : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
              }`}
            >
              {link.label}
            </a>
          );
        })}
      </div>
    </nav>
  );
}

export default function ShowZoPage() {
  return (
    <div className="showzo-container">
      <NavBar />
      <ShowZoApp />
    </div>
  );
}
