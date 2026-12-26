import { cn } from '../../lib/utils.js';

export function Skeleton({ className, ...props }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'animate-pulse rounded-md bg-bg-secondary border border-border/60',
        className,
      )}
      {...props}
    />
  );
}
