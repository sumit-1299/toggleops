import { useId, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  History,
  PlusCircle,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { Badge, EnvironmentBadge } from '../../../components/ui/index.js';
import {
  formatActorName,
  formatExactTimestamp,
  formatRelativeTime,
} from '../../dashboard/dashboardUtils.js';
import { SettingTypeBadge } from '../../settings/components/SettingValueDisplay.jsx';
import { getEventKindAndType } from '../historyUtils.js';
import { HistoryChangeDetails } from './HistoryChangeDetails.jsx';
import { cn } from '../../../lib/utils.js';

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

export function HistoryEventRow({ event, defaultExpanded = false }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const detailsId = useId();

  const config = ACTION_CONFIG[event.action] ?? {
    label: event.action,
    variant: 'neutral',
    icon: History,
  };
  const Icon = config.icon;
  const { kind, type } = getEventKindAndType(event);
  const actorName = formatActorName(event.actor);
  const actorEmail =
    typeof event.actor?.email === 'string' &&
    event.actor.email.trim() !== '' &&
    event.actor.email.trim() !== actorName
      ? event.actor.email.trim()
      : null;
  const relativeTime = formatRelativeTime(event.createdAt);
  const exactTime = formatExactTimestamp(event.createdAt);
  const isDescriptionOnly = event.action === 'updated' && event.environments.length === 0;

  return (
    <li className="transition-colors hover:bg-surface-hover/40">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={detailsId}
        onClick={() => setExpanded((current) => !current)}
        className={cn(
          'flex w-full flex-col gap-2.5 px-4 py-3.5 text-left transition-colors sm:px-5',
          'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-focus-ring',
          expanded && 'bg-surface-hover/30',
        )}
      >
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-text-muted">
              {expanded ? (
                <ChevronDown className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              )}
            </span>

            <Badge variant={config.variant} className="font-mono text-[10px] uppercase">
              <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
              {config.label}
            </Badge>

            <code className="font-mono text-[13px] font-medium break-all text-text">
              {event.key}
            </code>

            {kind && (
              <Badge variant="neutral" className="font-mono text-[10px] uppercase">
                {kind === 'feature_flag' ? 'Flag' : 'Config'}
              </Badge>
            )}

            {type && <SettingTypeBadge type={type} />}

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

          <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-7 text-xs text-text-secondary lg:max-w-[45%] lg:shrink-0 lg:pl-0">
            <span className="max-w-full font-medium break-words text-text">
              {actorName}
            </span>
            {actorEmail && (
              <span className="min-w-0 font-mono text-[11px] break-all text-text-muted">
                {actorEmail}
              </span>
            )}
            <span aria-hidden="true" className="text-text-muted">
              &middot;
            </span>
            <time
              dateTime={event.createdAt}
              title={exactTime}
              aria-label={`${relativeTime} (${exactTime})`}
              className="font-mono text-[11px] whitespace-nowrap text-text-muted"
            >
              {relativeTime}
            </time>
          </div>
        </div>
      </button>

      {expanded && <HistoryChangeDetails id={detailsId} event={event} />}
    </li>
  );
}
