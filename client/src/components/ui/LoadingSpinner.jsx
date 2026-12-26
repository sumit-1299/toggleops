import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/utils.js';

const SIZE_CLASSES = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-7 w-7',
};

export function LoadingSpinner({
  size = 'md',
  label = 'Loading…',
  showLabel = false,
  className,
}) {
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn('inline-flex items-center gap-2 text-text-secondary', className)}
    >
      <Loader2
        className={cn(
          'shrink-0 animate-spin text-accent-text',
          SIZE_CLASSES[size] ?? SIZE_CLASSES.md,
        )}
        aria-hidden="true"
      />
      <span className={showLabel ? 'text-sm' : 'sr-only'}>{label}</span>
    </span>
  );
}
