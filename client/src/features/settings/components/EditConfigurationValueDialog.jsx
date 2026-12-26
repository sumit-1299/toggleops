import { useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { Button, Dialog, EnvironmentBadge } from '../../../components/ui/index.js';
import { parseFiniteNumberInput } from '../settingSchemas.js';
import { ConfigurationValueField } from './ConfigurationValueField.jsx';
import { SettingTypeBadge, SettingValueDisplay } from './SettingValueDisplay.jsx';

function toInitialInputValue(value, type) {
  if (type === 'boolean') return value === true;
  if (type === 'number') return typeof value === 'number' ? String(value) : '';
  return typeof value === 'string' ? value : '';
}

function EditConfigurationValueForm({
  target,
  isPending,
  formError,
  onClearError,
  onCancel,
  onSubmitValue,
}) {
  const { projectName, setting, environment } = target;
  const currentValue = setting.values[environment];
  const [rawValue, setRawValue] = useState(() =>
    toInitialInputValue(currentValue, setting.type),
  );
  const [touched, setTouched] = useState(false);

  let parsedResult = { valid: true, value: rawValue };
  if (setting.type === 'number') {
    parsedResult = parseFiniteNumberInput(rawValue);
  } else if (setting.type === 'boolean') {
    parsedResult =
      typeof rawValue === 'boolean'
        ? { valid: true, value: rawValue }
        : { valid: false, error: 'Select true or false' };
  }

  const isChanged = parsedResult.valid && parsedResult.value !== currentValue;
  const validationError = !parsedResult.valid && touched ? parsedResult.error : undefined;

  const handleSubmit = (event) => {
    event.preventDefault();
    if (isPending) return;
    setTouched(true);
    if (!parsedResult.valid || !isChanged) return;
    onSubmitValue(target, parsedResult.value);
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

      <dl className="space-y-2 rounded-md border border-border bg-bg-secondary p-3.5 text-xs">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Project</dt>
          <dd className="truncate font-medium text-text">{projectName}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Configuration key</dt>
          <dd className="truncate font-mono font-medium text-text">{setting.key}</dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Type</dt>
          <dd>
            <SettingTypeBadge type={setting.type} />
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-text-secondary">Environment</dt>
          <dd>
            <EnvironmentBadge environment={environment} />
          </dd>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
          <dt className="text-text-secondary">Current value</dt>
          <dd className="max-w-full">
            <SettingValueDisplay value={currentValue} type={setting.type} />
          </dd>
        </div>
      </dl>

      <ConfigurationValueField
        label="New value"
        type={setting.type}
        value={rawValue}
        autoFocus
        disabled={isPending}
        error={validationError}
        hint={
          setting.type === 'string'
            ? 'Empty strings and leading/trailing whitespace are preserved.'
            : setting.type === 'number'
              ? 'Enter a finite number (integers, zero, negatives, or decimals).'
              : undefined
        }
        onChange={(nextValue) => {
          setRawValue(nextValue);
          if (formError) onClearError?.();
        }}
        onBlur={() => setTouched(true)}
      />

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="secondary" disabled={isPending} onClick={onCancel}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={isPending}
          disabled={isPending || !parsedResult.valid || !isChanged}
        >
          {environment === 'production'
            ? 'Continue to confirm'
            : isPending
              ? 'Saving…'
              : 'Save value'}
        </Button>
      </div>
    </form>
  );
}

export function EditConfigurationValueDialog({
  target,
  isPending = false,
  formError = null,
  onClearError,
  onCancel,
  onSubmitValue,
}) {
  const open = Boolean(target);

  return (
    <Dialog
      open={open}
      onClose={onCancel}
      dismissible={!isPending}
      title="Edit configuration value"
      description="Update the value for the selected environment only. Other environments are preserved."
    >
      {target && (
        <EditConfigurationValueForm
          key={`${target.projectId}-${target.setting.key}-${target.environment}-${String(target.setting.values[target.environment])}`}
          target={target}
          isPending={isPending}
          formError={formError}
          onClearError={onClearError}
          onCancel={onCancel}
          onSubmitValue={onSubmitValue}
        />
      )}
    </Dialog>
  );
}
