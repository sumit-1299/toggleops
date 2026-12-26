import { cn } from '../../lib/utils.js';

export function LogoMark({ className, size = 24 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <rect
        width="32"
        height="32"
        rx="8"
        className="fill-surface stroke-border-strong"
        strokeWidth="1.5"
      />
      <rect
        x="6"
        y="10"
        width="20"
        height="12"
        rx="6"
        className="fill-bg stroke-accent"
        strokeWidth="1.75"
      />
      <circle cx="20" cy="16" r="3.5" className="fill-accent" />
    </svg>
  );
}

export function Logo({
  className,
  markSize = 24,
  showWordmark = true,
  wordmarkClassName,
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <LogoMark size={markSize} />
      {showWordmark && (
        <span
          className={cn(
            'text-[15px] font-semibold tracking-tight text-text',
            wordmarkClassName,
          )}
        >
          Toggle<span className="text-accent-text">Ops</span>
        </span>
      )}
    </span>
  );
}
