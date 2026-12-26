import { useId } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../../../components/ui/index.js';
import { ALLOWED_PAGE_SIZES } from '../historySchemas.js';

export function HistoryPagination({
  pagination,
  isFetching = false,
  onPageChange,
  onLimitChange,
}) {
  const selectId = useId();
  const { total, page, limit, totalPages } = pagination;
  const hasPrevious = page > 1;
  const hasNext = totalPages > 0 && page < totalPages;
  const displayPage = totalPages === 0 ? 0 : page;

  return (
    <nav
      aria-label="Audit history pagination"
      className="flex flex-col gap-3 rounded-lg border border-border bg-surface px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
        <span className="font-mono tabular-nums">
          {total} {total === 1 ? 'event' : 'events'} total
        </span>

        <span
          aria-hidden="true"
          className="hidden h-3.5 w-px bg-border sm:inline-block"
        />

        <div className="inline-flex items-center gap-2">
          <label htmlFor={selectId} className="text-xs text-text-secondary">
            Per page
          </label>
          <select
            id={selectId}
            value={limit}
            disabled={isFetching}
            onChange={(event) => onLimitChange(Number(event.target.value))}
            className="h-8 rounded-md border border-border bg-bg-secondary px-2 font-mono text-xs text-text transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-55"
          >
            {ALLOWED_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        <span className="font-mono text-xs text-text-secondary tabular-nums">
          Page {displayPage} of {totalPages}
        </span>

        <div className="inline-flex items-center gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            disabled={!hasPrevious || isFetching}
            onClick={() => onPageChange(page - 1)}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            disabled={!hasNext || isFetching}
            onClick={() => onPageChange(page + 1)}
            aria-label="Next page"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </nav>
  );
}
