import { useEffect, useId, useRef } from 'react';
import { Search, X } from 'lucide-react';
import { MAX_SETTING_SEARCH_LENGTH } from '../settingSchemas.js';
import { cn } from '../../../lib/utils.js';

export function SettingsSearchBar({
  value,
  onChange,
  onDebouncedChange,
  debounceMs = 300,
  placeholder = 'Search by key…',
  ariaLabel = 'Search by key',
  className,
}) {
  const inputId = useId();
  const timerRef = useRef(null);
  const onDebouncedRef = useRef(onDebouncedChange);

  useEffect(() => {
    onDebouncedRef.current = onDebouncedChange;
  }, [onDebouncedChange]);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const scheduleDebounced = (nextValue) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      onDebouncedRef.current?.(nextValue);
    }, debounceMs);
  };

  const handleChange = (event) => {
    const nextValue = event.target.value;
    onChange(nextValue);
    scheduleDebounced(nextValue);
  };

  const handleClear = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    onChange('');
    onDebouncedRef.current?.('');
  };

  return (
    <div className={cn('relative w-full sm:max-w-xs', className)}>
      <Search
        className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-text-muted"
        aria-hidden="true"
      />
      <input
        id={inputId}
        type="search"
        value={value}
        onChange={handleChange}
        maxLength={MAX_SETTING_SEARCH_LENGTH}
        placeholder={placeholder}
        aria-label={ariaLabel}
        spellCheck={false}
        autoComplete="off"
        className={cn(
          'h-9 w-full rounded-md border border-border bg-bg-secondary pr-8 pl-9 font-mono text-[13px] text-text',
          'placeholder:font-sans placeholder:text-sm placeholder:text-text-muted',
          'transition-colors hover:border-border-strong',
          'focus-visible:border-focus-ring focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus-ring/40',
          '[&::-webkit-search-cancel-button]:hidden',
        )}
      />
      {value && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear search"
          className="absolute top-1/2 right-1.5 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-focus-ring"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
