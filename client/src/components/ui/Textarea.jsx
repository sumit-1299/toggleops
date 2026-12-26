import { forwardRef, useId } from 'react';
import { cn } from '../../lib/utils.js';
import { inputBaseClasses } from './fieldStyles.js';

export const Textarea = forwardRef(function Textarea(
  {
    id,
    label,
    hint,
    error,
    className,
    wrapperClassName,
    rows = 3,
    mono = false,
    required = false,
    ...props
  },
  ref,
) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = hint ? `${textareaId}-hint` : undefined;
  const errorId = error ? `${textareaId}-error` : undefined;
  const describedBy =
    [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={cn('space-y-1.5', wrapperClassName)}>
      {label && (
        <label htmlFor={textareaId} className="block text-sm font-medium text-text">
          {label}
          {required && (
            <span className="ml-1 text-danger-text" aria-hidden="true">
              *
            </span>
          )}
        </label>
      )}
      <textarea
        ref={ref}
        id={textareaId}
        rows={rows}
        required={required}
        aria-invalid={error ? 'true' : props['aria-invalid']}
        aria-describedby={describedBy}
        className={cn(
          inputBaseClasses,
          'min-h-[84px] resize-y py-2',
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
