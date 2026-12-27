import { ArrowRight, Trash2 } from 'lucide-react';
import { EnvironmentBadge } from '../../../components/ui/index.js';
import {
  FlagStatusBadge,
  SettingValueDisplay,
} from '../../settings/components/SettingValueDisplay.jsx';
import { getUpdatedFieldChanges } from '../historyUtils.js';

const ENV_LIST = ['development', 'staging', 'production'];

function SnapshotValue({ snapshot, value }) {
  if (snapshot.kind === 'feature_flag') {
    return <FlagStatusBadge enabled={value === true} />;
  }
  return <SettingValueDisplay value={value} type={snapshot.type} />;
}

function DescriptionText({ value }) {
  if (typeof value !== 'string' || value === '') {
    return (
      <span className="inline-flex items-center rounded border border-dashed border-border-strong bg-bg-secondary px-1.5 py-0.5 font-mono text-[11px] italic text-text-muted">
        empty string
      </span>
    );
  }
  return (
    <span className="inline-block max-w-full rounded border border-border bg-bg-secondary px-1.5 py-0.5 text-xs break-words whitespace-pre-wrap text-text">
      {value}
    </span>
  );
}

export function HistoryChangeDetails({ event, id }) {
  const { action, before, after } = event;

  if (action === 'created') {
    if (!after) {
      return (
        <div
          id={id}
          className="border-t border-border bg-bg-secondary/50 px-5 py-4 text-xs text-text-secondary"
        >
          Initial snapshot unavailable for this event.
        </div>
      );
    }

    return (
      <div
        id={id}
        className="space-y-3 border-t border-border bg-bg-secondary/50 px-4 py-4 sm:px-5"
      >
        <div className="space-y-1">
          <p className="font-mono text-[11px] font-medium text-text-muted uppercase">
            Initial description
          </p>
          <DescriptionText value={after.description} />
        </div>

        <div className="space-y-2">
          <p className="font-mono text-[11px] font-medium text-text-muted uppercase">
            Initial values
          </p>
          <div className="grid gap-2 sm:grid-cols-3">
            {ENV_LIST.map((env) => (
              <div
                key={env}
                className="flex flex-col items-start gap-1.5 rounded-md border border-border bg-surface p-3"
              >
                <EnvironmentBadge environment={env} compact />
                <div className="max-w-full">
                  <SnapshotValue snapshot={after} value={after.values[env]} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (action === 'deleted') {
    return (
      <div
        id={id}
        className="space-y-3 border-t border-border bg-danger-subtle/30 px-4 py-4 sm:px-5"
      >
        <div className="flex items-start gap-2 text-xs text-danger-text">
          <Trash2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            This setting was permanently deleted across all environments. The previous
            snapshot is retained below for audit purposes.
          </span>
        </div>

        {before ? (
          <>
            <div className="space-y-1">
              <p className="font-mono text-[11px] font-medium text-text-muted uppercase">
                Previous description
              </p>
              <DescriptionText value={before.description} />
            </div>

            <div className="space-y-2">
              <p className="font-mono text-[11px] font-medium text-text-muted uppercase">
                Retained snapshot values
              </p>
              <div className="grid gap-2 sm:grid-cols-3">
                {ENV_LIST.map((env) => (
                  <div
                    key={env}
                    className="flex flex-col items-start gap-1.5 rounded-md border border-danger-border/60 bg-surface p-3"
                  >
                    <EnvironmentBadge environment={env} compact />
                    <div className="max-w-full">
                      <SnapshotValue snapshot={before} value={before.values[env]} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        ) : (
          <p className="text-xs text-text-secondary">
            Previous snapshot unavailable for this event.
          </p>
        )}
      </div>
    );
  }

  // Updated action
  const changes = getUpdatedFieldChanges(event);

  return (
    <div
      id={id}
      className="space-y-3 border-t border-border bg-bg-secondary/50 px-4 py-4 sm:px-5"
    >
      <p className="font-mono text-[11px] font-medium text-text-muted uppercase">
        Changed fields
      </p>

      {changes.length === 0 ? (
        <p className="text-xs text-text-secondary">
          Change comparison details are unavailable for this event.
        </p>
      ) : (
        <div className="space-y-2.5">
          {changes.map((change) => (
            <div
              key={change.field}
              className="rounded-md border border-border bg-surface p-3"
            >
              <div className="mb-2">
                {change.isDescription ? (
                  <span className="font-mono text-[11px] font-medium text-text-secondary uppercase">
                    Description
                  </span>
                ) : (
                  <EnvironmentBadge environment={change.field} compact />
                )}
              </div>

              <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center">
                <div className="min-w-0 space-y-1">
                  <span className="block font-mono text-[10px] text-text-muted uppercase">
                    Before
                  </span>
                  {change.isDescription ? (
                    <DescriptionText value={change.before} />
                  ) : change.kind === 'feature_flag' ? (
                    <FlagStatusBadge enabled={change.before === true} />
                  ) : (
                    <SettingValueDisplay value={change.before} type={change.type} />
                  )}
                </div>

                <ArrowRight
                  className="hidden h-4 w-4 text-text-muted sm:block"
                  aria-hidden="true"
                />

                <div className="min-w-0 space-y-1">
                  <span className="block font-mono text-[10px] text-accent-text uppercase">
                    After
                  </span>
                  {change.isDescription ? (
                    <DescriptionText value={change.after} />
                  ) : change.kind === 'feature_flag' ? (
                    <FlagStatusBadge enabled={change.after === true} />
                  ) : (
                    <SettingValueDisplay value={change.after} type={change.type} />
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
