import { useRef } from 'react';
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
  const tabRefs = useRef([]);

  const handleKeyDown = (event, currentIndex) => {
    if (disabled) return;

    let nextIndex;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        nextIndex = (currentIndex + 1) % ENVIRONMENT_OPTIONS.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        nextIndex =
          (currentIndex - 1 + ENVIRONMENT_OPTIONS.length) % ENVIRONMENT_OPTIONS.length;
        break;
      case 'Home':
        nextIndex = 0;
        break;
      case 'End':
        nextIndex = ENVIRONMENT_OPTIONS.length - 1;
        break;
      default:
        return;
    }

    event.preventDefault();
    const nextOption = ENVIRONMENT_OPTIONS[nextIndex];
    tabRefs.current[nextIndex]?.focus();
    onChange(nextOption.value);
  };

  return (
    <div
      role="tablist"
      aria-label="Select environment"
      className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-border bg-bg-secondary p-1"
    >
      {ENVIRONMENT_OPTIONS.map((option, index) => {
        const isActive = value === option.value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            tabIndex={isActive ? 0 : -1}
            aria-selected={isActive}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(event, index)}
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
