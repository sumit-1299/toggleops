import { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils.js';

export const ToggleSwitch = forwardRef(function ToggleSwitch(
  {
    id,
    checked = false,
    onCheckedChange,
    label,
    description,
    disabled = false,
    showStateText = true,
    onLabel = 'On',
    offLabel = 'Off',
    size = 'md',
    className,
    wrapperClassName,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const switchId = id ?? generatedId;
  const labelId = label ? `${switchId}-label` : undefined;
  const descriptionId = description ? `${switchId}-description` : undefined;

  const isSmall = size === 'sm';

  const handleToggle = () => {
    if (disabled) return;
    onCheckedChange?.(!checked);
  };

  return (
    <div className={cn('inline-flex items-start gap-3', wrapperClassName)}>
      <button
        ref={ref}
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId ?? props['aria-labelledby']}
        aria-describedby={descriptionId ?? props['aria-describedby']}
        disabled={disabled}
        onClick={handleToggle}
        className={cn(
          'relative inline-flex shrink-0 cursor-pointer items-center rounded-full border transition-colors duration-150',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
          'disabled:cursor-not-allowed disabled:opacity-50',
          isSmall ? 'h-5 w-9' : 'h-6 w-11',
          checked
            ? 'border-accent bg-accent'
            : 'border-border-strong bg-bg-secondary hover:bg-surface-hover',
          className,
        )}
        {...props}
      >
        <span
          aria-hidden="true"
          className={cn(
            'pointer-events-none inline-block rounded-full shadow-xs transition-transform duration-150',
            isSmall ? 'h-3.5 w-3.5' : 'h-4 w-4',
            checked
              ? cn(
                  'bg-accent-foreground',
                  isSmall ? 'translate-x-[18px]' : 'translate-x-[22px]',
                )
              : cn('bg-text-secondary', isSmall ? 'translate-x-0.5' : 'translate-x-1'),
          )}
        />
      </button>

      {(label || description || showStateText) && (
        <div className="flex flex-col gap-0.5 pt-0.5">
          <div className="flex items-center gap-2">
            {label && (
              <label
                id={labelId}
                htmlFor={switchId}
                className={cn(
                  'text-sm leading-none font-medium text-text',
                  disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
                )}
              >
                {label}
              </label>
            )}
            {showStateText && (
              <span
                className={cn(
                  'font-mono text-[11px] font-medium uppercase',
                  checked ? 'text-accent-text' : 'text-text-secondary',
                )}
              >
                {checked ? onLabel : offLabel}
              </span>
            )}
          </div>
          {description && (
            <p id={descriptionId} className="text-xs text-text-secondary">
              {description}
            </p>
          )}
        </div>
      )}
    </div>
  );
});
