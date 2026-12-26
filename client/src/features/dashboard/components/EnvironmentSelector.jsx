import { cn } from '../../../lib/utils.js';

const ENVIRONMENT_OPTIONS = [
  {
    value: 'development',
    label: 'Development',
    activeClasses: 'bg-info-subtle text-info-text border-info-border',
    dotClass: 'bg-info-text',
  },
  {
    value: 'staging',
    label: 'Staging',
    activeClasses: 'bg-warning-subtle text-warning-text border-warning-border',
    dotClass: 'bg-warning-text',
  },
  {
    value: 'production',
    label: 'Production',
    activeClasses: 'bg-danger-subtle text-danger-text border-danger-border',
    dotClass: 'bg-danger-text',
  },
];

export function EnvironmentSelector({ value, onChange, disabled = false }) {
  return (
    <div
      role="tablist"
      aria-label="Select environment"
      className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-bg-secondary p-1"
    >
      {ENVIRONMENT_OPTIONS.map((option) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isActive}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
              'disabled:cursor-not-allowed disabled:opacity-55',
              isActive
                ? option.activeClasses
                : 'border-transparent text-text-secondary hover:bg-surface-hover hover:text-text',
            )}
          >
            <span
              className={cn(
                'h-1.5 w-1.5 rounded-full',
                isActive ? option.dotClass : 'bg-text-muted',
              )}
              aria-hidden="true"
            />
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
