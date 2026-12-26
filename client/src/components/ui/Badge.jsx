import { cn } from '../../lib/utils.js';

const BADGE_VARIANTS = {
  neutral: 'bg-bg-secondary text-text-secondary border-border',
  accent: 'bg-accent-subtle text-accent-text border-accent/25',
  danger: 'bg-danger-subtle text-danger-text border-danger-border',
  warning: 'bg-warning-subtle text-warning-text border-warning-border',
  info: 'bg-info-subtle text-info-text border-info-border',
};

export function Badge({ variant = 'neutral', className, children, ...props }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap',
        BADGE_VARIANTS[variant] ?? BADGE_VARIANTS.neutral,
        className,
      )}
      {...props}
    >
      {children}
    </span>
  );
}
