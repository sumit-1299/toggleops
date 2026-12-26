import { cn } from '../../../lib/utils.js';

export function FlagStatusBadge({ enabled, environment, flagKey }) {
  const stateText = enabled ? 'ON' : 'OFF';
  const ariaLabel =
    flagKey && environment
      ? `${flagKey} in ${environment}: ${stateText}`
      : `${stateText}`;

  return (
    <span
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium whitespace-nowrap',
        enabled
          ? 'border-accent/25 bg-accent-subtle text-accent-text'
          : 'border-border bg-bg-secondary text-text-secondary',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          enabled ? 'bg-accent' : 'bg-text-muted',
        )}
        aria-hidden="true"
      />
      {stateText}
    </span>
  );
}

export function SettingTypeBadge({ type }) {
  const variantClasses =
    type === 'boolean'
      ? 'border-accent/25 bg-accent-subtle text-accent-text'
      : type === 'number'
        ? 'border-warning-border bg-warning-subtle text-warning-text'
        : 'border-info-border bg-info-subtle text-info-text';

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium lowercase whitespace-nowrap',
        variantClasses,
      )}
    >
      {type}
    </span>
  );
}

export function SettingValueDisplay({ value, type }) {
  if (type === 'boolean' || typeof value === 'boolean') {
    const isTrue = value === true;
    return (
      <span
        className={cn(
          'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-[12px] font-medium whitespace-nowrap',
          isTrue
            ? 'border-accent/25 bg-accent-subtle text-accent-text'
            : 'border-border bg-bg-secondary text-text-secondary',
        )}
      >
        {isTrue ? 'true' : 'false'}
      </span>
    );
  }

  if (type === 'number' || typeof value === 'number') {
    return (
      <span className="inline-flex items-center rounded border border-warning-border/70 bg-warning-subtle/60 px-1.5 py-0.5 font-mono text-[12px] font-medium tabular-nums text-warning-text">
        {String(value)}
      </span>
    );
  }

  if (typeof value === 'string' && value === '') {
    return (
      <span className="inline-flex items-center rounded border border-dashed border-border-strong bg-bg-secondary px-1.5 py-0.5 font-mono text-[11px] italic text-text-muted">
        empty string
      </span>
    );
  }

  return (
    <span
      title={typeof value === 'string' ? value : undefined}
      className="inline-block max-w-full rounded border border-border bg-bg-secondary px-1.5 py-0.5 font-mono text-[12px] break-all whitespace-pre-wrap text-text"
    >
      {String(value)}
    </span>
  );
}
