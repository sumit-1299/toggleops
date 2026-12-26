import { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils.js';
import { inputBaseClasses } from './fieldStyles.js';

export const Input = forwardRef(function Input(
  {
    id,
    label,
    hint,
    error,
    className,
    wrapperClassName,
    mono = false,
    type = 'text',
    required = false,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = hint ? `${inputId}-hint` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  const describedBy =
    [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={inputId} className="block text-sm font-medium text-text">
          {label}
          {required && (
            <span className="ml-1 text-danger-text" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <input
        ref={ref}
        id={inputId}
        type={type}
        required={required}
        aria-invalid={error ? 'true' : props['aria-invalid']}
        aria-describedby={describedBy}
        className={cn(
          inputBaseClasses,
          'h-9',
          mono && 'font-mono text-[13px]',
          className,
        )}
        {...props}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-text-secondary">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      )}
    </div>
  );
});
