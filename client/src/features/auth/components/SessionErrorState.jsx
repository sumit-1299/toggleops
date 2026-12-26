import { Link } from 'react-router-dom';
import { Logo } from '../../../components/layout/Logo.jsx';
import { ErrorState, ThemeToggle } from '../../../components/ui/index.js';
import { getAuthErrorMessage } from '../authUtils.js';

export function SessionErrorState({ error, onRetry, isFetching = false }) {
  return (
    <div className="flex min-h-screen flex-col bg-bg text-text">
      <header className="flex h-14 items-center justify-between border-b border-border bg-bg-secondary/80 px-4 sm:px-6">
        <Logo markSize={24} />
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-12">
        <ErrorState
          title="Unable to verify your session"
          message={getAuthErrorMessage(error, 'login')}
          code={error?.code}
          onRetry={onRetry}
          retrying={isFetching}
          className="w-full"
        />
        <Link
          to="/login"
          className="mt-4 text-xs font-medium text-text-secondary underline-offset-4 transition-colors hover:text-text hover:underline"
        >
          Go to sign in
        </Link>
      </main>
    </div>
  );
}
