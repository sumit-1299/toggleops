import { AlertTriangle, RotateCw } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { Button } from './Button.jsx';

export function ErrorState({
  title = 'Something went wrong',
  message = 'Unable to load this content. Please try again.',
  code,
  onRetry,
  retryLabel = 'Try again',
  retrying = false,
  className,
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-lg border border-danger-border bg-danger-subtle px-6 py-8 text-center',
        className,
      )}
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-danger-border bg-surface text-danger-text">
        <AlertTriangle className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-text">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-text-secondary">{message}</p>
      {code && (
        <p className="mt-2 font-mono text-[11px] uppercase tracking-wide text-danger-text">
          {code}
        </p>
      )}
      {onRetry && (
        <Button
          variant="secondary"
          size="sm"
          loading={retrying}
          onClick={onRetry}
          className="mt-4"
        >
          {!retrying && <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />}
          {retryLabel}
        </Button>
      )}
    </div>
  );
}
