import { ArrowRight, History, PlusCircle, RefreshCw, Trash2 } from 'lucide-react';
import { Badge, EmptyState, EnvironmentBadge } from '../../../components/ui/index.js';
import {
  formatActorName,
  formatExactTimestamp,
  formatRelativeTime,
  getChangeSummaryItems,
} from '../dashboardUtils.js';

const ACTION_CONFIG = {
  created: {
    label: 'Created',
    variant: 'accent',
    icon: PlusCircle,
  },
  updated: {
    label: 'Updated',
    variant: 'info',
    icon: RefreshCw,
  },
  deleted: {
    label: 'Deleted',
    variant: 'danger',
    icon: Trash2,
  },
};

export function RecentActivityList({ events = [] }) {
  if (events.length === 0) {
    return (
      <EmptyState
        icon={History}
        title="No recent activity"
        description="Committed flag and configuration changes in this project will appear here."
        className="border-0 bg-transparent py-10"
      />
    );
  }

  return (
    <ul className="divide-y divide-border" aria-label="Recent project activity">
      {events.map((event) => {
        const config = ACTION_CONFIG[event.action] ?? {
          label: event.action,
          variant: 'neutral',
          icon: History,
        };
        const Icon = config.icon;
        const actorName = formatActorName(event.actor);
        const exactTime = formatExactTimestamp(event.createdAt);
        const relativeTime = formatRelativeTime(event.createdAt);
        const summaryItems = getChangeSummaryItems(event);
        const isDescriptionOnly =
          event.action === 'updated' && event.environments.length === 0;

        return (
          <li key={event.id} className="space-y-2 px-5 py-3.5">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge
                  variant={config.variant}
                  className="font-mono text-[10px] uppercase"
                >
                  <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  {config.label}
                </Badge>

                <code className="truncate font-mono text-[13px] font-medium text-text">
                  {event.key}
                </code>

                {isDescriptionOnly ? (
                  <Badge variant="neutral" className="font-mono text-[10px] uppercase">
                    Description
                  </Badge>
                ) : (
                  event.environments.map((env) => (
                    <EnvironmentBadge key={env} environment={env} compact />
                  ))
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2 text-xs text-text-secondary">
                <span className="truncate">{actorName}</span>
                <span aria-hidden="true" className="text-text-muted">
                  &middot;
                </span>
                <time
                  dateTime={event.createdAt}
                  title={exactTime}
                  aria-label={`${relativeTime} (${exactTime})`}
                  className="whitespace-nowrap font-mono text-[11px] text-text-muted"
                >
                  {relativeTime}
                </time>
              </div>
            </div>

            {summaryItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pl-0.5 text-xs">
                {summaryItems.map((item, idx) => (
                  <div
                    key={`${event.id}-${item.label}-${idx}`}
                    className="inline-flex max-w-full flex-wrap items-center gap-1.5 font-mono text-[11px]"
                  >
                    <span className="text-text-muted uppercase">{item.label}:</span>
                    {'before' in item && item.after !== null ? (
                      <>
                        <span className="break-all rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-text-secondary">
                          {item.before}
                        </span>
                        <ArrowRight
                          className="h-3 w-3 shrink-0 text-text-muted"
                          aria-hidden="true"
                        />
                        <span className="break-all rounded border border-accent/25 bg-accent-subtle px-1.5 py-0.5 text-accent-text">
                          {item.after}
                        </span>
                      </>
                    ) : 'before' in item ? (
                      <span className="break-all rounded border border-danger-border bg-danger-subtle px-1.5 py-0.5 text-danger-text line-through">
                        {item.before}
                      </span>
                    ) : (
                      <span className="break-all rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-text">
                        {item.value}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
