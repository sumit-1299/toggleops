import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo } from '../components/layout/Logo.jsx';
import { Badge, ThemeToggle } from '../components/ui/index.js';

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="border-b border-border bg-bg-secondary/80">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
          <Logo markSize={24} />
          <ThemeToggle />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-16 text-center sm:px-6">
        <Badge variant="neutral" className="font-mono text-[11px]">
          404
        </Badge>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-text">
          Page not found
        </h1>
        <p className="mt-2 max-w-sm text-sm text-text-secondary">
          The route you requested does not exist in this ToggleOps build.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-3.5 text-sm font-medium text-text shadow-xs transition-colors hover:bg-surface-hover hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to home
        </Link>
      </main>
    </div>
  );
}
