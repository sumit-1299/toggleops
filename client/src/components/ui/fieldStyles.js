import { cn } from '../../lib/utils.js';

export const inputBaseClasses = cn(
  'w-full rounded-md border border-border bg-bg-secondary px-3 text-sm text-text',
  'placeholder:text-text-muted transition-colors duration-150',
  'hover:border-border-strong',
  'focus-visible:border-focus-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring/40',
  'disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border',
  'aria-[invalid=true]:border-danger-border aria-[invalid=true]:focus-visible:outline-danger/40',
);
