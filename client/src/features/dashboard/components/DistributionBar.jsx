export function DistributionBar({ enabled = 0, disabled = 0, total = 0 }) {
  const hasFlags = total > 0;
  const enabledWidth = hasFlags ? (enabled / total) * 100 : 0;
  const disabledWidth = hasFlags ? (disabled / total) * 100 : 0;

  const ariaLabel = hasFlags
    ? `Feature flag distribution: ${enabled} enabled and ${disabled} disabled out of ${total} total`
    : 'Feature flag distribution: no feature flags created yet';

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-medium text-text">Flag distribution</span>
        {hasFlags ? (
          <div className="flex items-center gap-4 font-mono text-[11px] text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-accent" aria-hidden="true" />
              {enabled} enabled
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-full bg-border-strong"
                aria-hidden="true"
              />
              {disabled} disabled
            </span>
          </div>
        ) : (
          <span className="font-mono text-[11px] text-text-muted">
            0 flags configured
          </span>
        )}
      </div>

      <div
        role="img"
        aria-label={ariaLabel}
        className="flex h-2.5 w-full overflow-hidden rounded-full border border-border bg-bg-secondary"
      >
        {hasFlags && enabled > 0 && (
          <div
            className="h-full bg-accent transition-[width] duration-200"
            style={{ width: `${enabledWidth}%` }}
          />
        )}
        {hasFlags && disabled > 0 && (
          <div
            className="h-full bg-border-strong transition-[width] duration-200"
            style={{ width: `${disabledWidth}%` }}
          />
        )}
      </div>
    </div>
  );
}
