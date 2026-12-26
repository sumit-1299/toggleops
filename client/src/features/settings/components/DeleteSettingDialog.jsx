import { useId, useState } from 'react';
import { AlertCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import {
  Badge,
  Button,
  Dialog,
  EnvironmentBadge,
  Input,
} from '../../../components/ui/index.js';
import { getSettingErrorMessage } from '../settingUtils.js';
import { useDeleteSetting } from '../useSettings.js';
import {
  FlagStatusBadge,
  SettingTypeBadge,
  SettingValueDisplay,
} from './SettingValueDisplay.jsx';
import { cn } from '../../../lib/utils.js';

const ENV_LIST = ['development', 'staging', 'production'];

function DeleteSettingForm({
  projectId,
  projectName,
  setting,
  onClose,
  onBusyChange,
  onMutationStart,
  onMutationEnd,
}) {
  const checkboxId = useId();
  const deleteMutation = useDeleteSetting(projectId);
  const [typedKey, setTypedKey] = useState('');
  const [confirmedProduction, setConfirmedProduction] = useState(false);
  const [formError, setFormError] = useState(null);

  const isFlag = setting.kind === 'feature_flag';
  const keyMatches = typedKey === setting.key;
  const isBusy = deleteMutation.isPending;
  const canSubmit = keyMatches && confirmedProduction && !isBusy;

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!canSubmit) return;

    setFormError(null);
    onBusyChange?.(true);
    onMutationStart?.(projectId, setting.key);

    try {
      await deleteMutation.mutateAsync({
        key: setting.key,
        confirmProduction: true,
      });
      toast.success('Setting deleted', {
        description: `${setting.key} was removed across all environments. Audit history is retained.`,
      });
      onClose?.();
    } catch (error) {
      setFormError(getSettingErrorMessage(error, 'setting'));
    } finally {
      onBusyChange?.(false);
      onMutationEnd?.(projectId, setting.key);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger-border bg-danger-subtle px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <div className="flex items-start gap-2.5 rounded-md border border-danger-border bg-danger-subtle px-3.5 py-2.5 text-xs leading-relaxed text-danger-text">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <p>
          Deleting <code className="font-mono font-semibold">{setting.key}</code> is{' '}
          <strong>permanent</strong> and removes it across Development, Staging, and{' '}
          <strong>Production</strong>. Audit history will be retained.
        </p>
      </div>

      <dl className="space-y-2.5 rounded-md border border-border bg-bg-secondary p-3.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Project</dt>
          <dd className="truncate font-medium text-text">{projectName}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Setting key</dt>
          <dd className="truncate font-mono font-medium text-text">{setting.key}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Kind</dt>
          <dd className="flex items-center gap-1.5">
            <Badge variant="neutral" className="font-mono text-[10px] uppercase">
              {isFlag ? 'Feature flag' : 'Configuration'}
            </Badge>
            {!isFlag && <SettingTypeBadge type={setting.type} />}
          </dd>
        </div>

        <div className="space-y-2 border-t border-border pt-2.5">
          <dt className="text-text-secondary">Current values to be removed</dt>
          <dd className="space-y-1.5">
            {ENV_LIST.map((env) => (
              <div key={env} className="flex flex-wrap items-start justify-between gap-2">
                <EnvironmentBadge environment={env} compact />
                <div className="min-w-0 max-w-full">
                  {isFlag ? (
                    <FlagStatusBadge
                      enabled={setting.values[env] === true}
                      environment={env}
                      flagKey={setting.key}
                    />
                  ) : (
                    <SettingValueDisplay
                      value={setting.values[env]}
                      type={setting.type}
                    />
                  )}
                </div>
              </div>
            ))}
          </dd>
        </div>
      </dl>

      <Input
        label={`Type ${setting.key} to confirm`}
        mono
        autoComplete="off"
        spellCheck={false}
        disabled={isBusy}
        value={typedKey}
        onChange={(event) => setTypedKey(event.target.value)}
        placeholder={setting.key}
        error={
          typedKey.length > 0 && !keyMatches
            ? `Must match "${setting.key}" exactly`
            : undefined
        }
      />

      <div className="rounded-md border border-danger-border bg-danger-subtle/60 p-3">
        <label
          htmlFor={checkboxId}
          className={cn(
            'flex items-start gap-2.5 text-xs leading-relaxed text-text',
            isBusy ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
          )}
        >
          <input
            id={checkboxId}
            type="checkbox"
            checked={confirmedProduction}
            disabled={isBusy}
            onChange={(event) => setConfirmedProduction(event.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          />
          <span>
            I understand this permanently deletes this setting from{' '}
            <strong className="font-semibold">Production</strong> and all other
            environments.
          </span>
        </label>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button
          type="button"
          variant="secondary"
          data-autofocus
          disabled={isBusy}
          onClick={onClose}
        >
          Cancel
        </Button>
        <Button type="submit" variant="danger" loading={isBusy} disabled={!canSubmit}>
          {isBusy ? 'Deleting…' : 'Delete setting'}
        </Button>
      </div>
    </form>
  );
}

export function DeleteSettingDialog({ target, onClose, onMutationStart, onMutationEnd }) {
  const [busy, setBusy] = useState(false);
  const open = Boolean(target);

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose?.();
      }}
      dismissible={!busy}
      title="Delete setting"
      description="This action cannot be undone. Audit logs for this key will remain intact."
      className="max-w-lg"
    >
      {target && (
        <DeleteSettingForm
          key={`${target.projectId}-${target.setting.key}`}
          projectId={target.projectId}
          projectName={target.projectName}
          setting={target.setting}
          onClose={onClose}
          onBusyChange={setBusy}
          onMutationStart={onMutationStart}
          onMutationEnd={onMutationEnd}
        />
      )}
    </Dialog>
  );
}
