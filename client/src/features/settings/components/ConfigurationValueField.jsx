import { useId } from 'react';
import { inputBaseClasses } from '../../../components/ui/fieldStyles.js';
import { cn } from '../../../lib/utils.js';

export function ConfigurationValueField({
  id,
  label,
  type,
  value,
  onChange,
  onBlur,
  disabled = false,
  error,
  hint,
  autoFocus = false,
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const errorId = error ? `${fieldId}-error` : undefined;
  const hintId = hint ? `${fieldId}-hint` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

  if (type === 'boolean') {
    const isTrue = value === true;
    const isFalse = value === false;

    return (
      <div className="space-y-1.5">
        {label && <span className="block text-sm font-medium text-text">{label}</span>}
        <div
          role="radiogroup"
          aria-label={typeof label === 'string' ? label : 'Boolean value'}
          aria-describedby={describedBy}
          className="inline-flex w-full items-center gap-1 rounded-md border border-border bg-bg-secondary p-1"
        >
          {[
            { option: true, text: 'true' },
            { option: false, text: 'false' },
          ].map(({ option, text }) => {
            const selected = option ? isTrue : isFalse;
            return (
              <button
                key={text}
                type="button"
                role="radio"
                aria-checked={selected}
                data-autofocus={autoFocus && option ? true : undefined}
                disabled={disabled}
                onClick={() => onChange(option)}
                onBlur={onBlur}
                className={cn(
                  'h-7 flex-1 rounded font-mono text-xs font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                  'disabled:cursor-not-allowed disabled:opacity-55',
                  selected
                    ? option
                      ? 'border border-accent/30 bg-accent-subtle text-accent-text'
                      : 'border border-border-strong bg-surface text-text shadow-xs'
                    : 'border border-transparent text-text-secondary hover:text-text',
                )}
              >
                {text}
              </button>
            );
          })}
        </div>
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
  }

  if (type === 'number') {
    return (
      <div className="space-y-1.5">
        {label && (
          <label htmlFor={fieldId} className="block text-sm font-medium text-text">
            {label}
          </label>
        )}
        <input
          id={fieldId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          data-autofocus={autoFocus || undefined}
          disabled={disabled}
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
          onBlur={onBlur}
          placeholder="e.g. 0, -5, 3.14"
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          className={cn(inputBaseClasses, 'h-9 font-mono text-[13px] tabular-nums')}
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
  }

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={fieldId} className="block text-sm font-medium text-text">
          {label}
        </label>
      )}
      <input
        id={fieldId}
        type="text"
        autoComplete="off"
        data-autofocus={autoFocus || undefined}
        disabled={disabled}
        value={typeof value === 'string' ? value : ''}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        placeholder="Leave blank for empty string"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        className={cn(inputBaseClasses, 'h-9 font-mono text-[13px]')}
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
}
