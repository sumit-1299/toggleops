import { AlertTriangle, ArrowRight } from 'lucide-react';
import { Button, Dialog, EnvironmentBadge } from '../../../components/ui/index.js';
import { SettingTypeBadge, SettingValueDisplay } from './SettingValueDisplay.jsx';
import { cn } from '../../../lib/utils.js';

function StatePill({ enabled }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs font-medium',
        enabled
          ? 'border-accent/25 bg-accent-subtle text-accent-text'
          : 'border-border bg-bg-secondary text-text-secondary',
      )}
    >
      <span
        className={cn(
          'h-1.5 w-1.5 rounded-full',
          enabled ? 'bg-accent' : 'bg-text-muted',
        )}
        aria-hidden="true"
      />
      {enabled ? 'ON' : 'OFF'}
    </span>
  );
}

export function ProductionConfirmDialog({
  pending,
  isPending = false,
  onCancel,
  onConfirm,
}) {
  const open = Boolean(pending);
  const isConfiguration = pending?.kind === 'configuration';
  const targetKey = isConfiguration ? pending.settingKey : pending?.flagKey;

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      dismissible={!isPending}
      title="Confirm production change"
      description="Review the impact carefully before applying this change to production."
    >
      {pending && (
        <div
          key={`${pending.projectId}-${targetKey}-${pending.type ?? 'boolean'}-${String(pending.currentValue)}-${String(pending.nextValue)}`}
          className="space-y-4"
        >
          <div className="flex items-start gap-2.5 rounded-md border border-danger-border bg-danger-subtle px-3.5 py-2.5 text-xs leading-relaxed text-danger-text">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              This change affects the <strong>Production</strong> environment immediately
              upon saving. Ensure connected consumers are ready for the new{' '}
              {isConfiguration ? 'value' : 'state'}.
            </span>
          </div>

          <dl className="space-y-2.5 rounded-md border border-border bg-bg-secondary p-3.5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-text-secondary">Project</dt>
              <dd className="truncate font-medium text-text">{pending.projectName}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-text-secondary">Environment</dt>
              <dd>
                <EnvironmentBadge environment="production" />
              </dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-text-secondary">
                {isConfiguration ? 'Configuration' : 'Feature flag'}
              </dt>
              <dd className="truncate font-mono font-medium text-text">{targetKey}</dd>
            </div>
            {isConfiguration && pending.type && (
              <div className="flex items-center justify-between gap-3">
                <dt className="text-text-secondary">Type</dt>
                <dd>
                  <SettingTypeBadge type={pending.type} />
                </dd>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
              <dt className="text-text-secondary">Proposed change</dt>
              <dd className="inline-flex max-w-full flex-wrap items-center gap-2">
                {isConfiguration ? (
                  <>
                    <SettingValueDisplay
                      value={pending.currentValue}
                      type={pending.type}
                    />
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <SettingValueDisplay value={pending.nextValue} type={pending.type} />
                  </>
                ) : (
                  <>
                    <StatePill enabled={pending.currentValue} />
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 text-text-muted"
                      aria-hidden="true"
                    />
                    <StatePill enabled={pending.nextValue} />
                  </>
                )}
              </dd>
            </div>
          </dl>

          <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
            <Button
              type="button"
              variant="secondary"
              data-autofocus
              disabled={isPending}
              onClick={onCancel}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="danger"
              loading={isPending}
              disabled={isPending}
              onClick={() => onConfirm(pending)}
            >
              {isPending ? 'Updating…' : 'Confirm production change'}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
