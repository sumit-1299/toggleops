import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  EnvironmentBadge,
  Input,
  Textarea,
} from '../../../components/ui/index.js';
import {
  createConfigurationFormSchema,
  parseFiniteNumberInput,
} from '../settingSchemas.js';
import { getSettingErrorMessage } from '../settingUtils.js';
import { useCreateConfiguration } from '../useSettings.js';
import { ConfigurationValueField } from './ConfigurationValueField.jsx';
import { cn } from '../../../lib/utils.js';

const MAX_DESCRIPTION_LENGTH = 500;
const TYPE_OPTIONS = [
  { value: 'string', label: 'String' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
];
const ENVIRONMENTS = ['development', 'staging', 'production'];

function getDefaultValuesForType(type) {
  if (type === 'boolean') {
    return { development: false, staging: false, production: false };
  }
  return { development: '', staging: '', production: '' };
}

function CreateConfigurationForm({ projectId, projectName, onClose, onBusyChange }) {
  const checkboxId = useId();
  const checkboxErrorId = `${checkboxId}-error`;
  const createMutation = useCreateConfiguration(projectId);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    control,
    setValue,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createConfigurationFormSchema),
    mode: 'onTouched',
    defaultValues: {
      key: '',
      description: '',
      type: 'string',
      values: getDefaultValuesForType('string'),
      confirmProduction: false,
    },
  });

  const selectedType = useWatch({ control, name: 'type', defaultValue: 'string' });
  const descriptionValue = useWatch({ control, name: 'description', defaultValue: '' });
  const isBusy = isSubmitting || createMutation.isPending;

  const handleTypeChange = (nextType) => {
    if (isBusy || nextType === selectedType) return;
    setValue('type', nextType, { shouldValidate: false, shouldDirty: true });
    setValue('values', getDefaultValuesForType(nextType), {
      shouldValidate: false,
      shouldDirty: true,
    });
    setValue('confirmProduction', false, { shouldValidate: false });
    clearErrors(['values', 'confirmProduction']);
    setFormError(null);
  };

  const onSubmit = async (formValues) => {
    if (isBusy || formValues.confirmProduction !== true) return;
    setFormError(null);

    let typedValues;
    if (formValues.type === 'number') {
      typedValues = {};
      for (const env of ENVIRONMENTS) {
        const parsed = parseFiniteNumberInput(formValues.values[env]);
        if (!parsed.valid) return;
        typedValues[env] = parsed.value;
      }
    } else if (formValues.type === 'boolean') {
      typedValues = {
        development: formValues.values.development === true,
        staging: formValues.values.staging === true,
        production: formValues.values.production === true,
      };
    } else {
      typedValues = {
        development: formValues.values.development,
        staging: formValues.values.staging,
        production: formValues.values.production,
      };
    }

    onBusyChange?.(true);

    try {
      const created = await createMutation.mutateAsync({
        key: formValues.key,
        type: formValues.type,
        description: formValues.description,
        values: typedValues,
        confirmProduction: true,
      });
      toast.success('Configuration created', {
        description: `${created.key} (${created.type}) is now available across all environments.`,
      });
      onClose?.();
    } catch (error) {
      setFormError(getSettingErrorMessage(error, 'configuration'));
    } finally {
      onBusyChange?.(false);
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-danger-border bg-danger-subtle px-3.5 py-2.5 text-sm text-danger-text"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formError}</span>
        </div>
      )}

      <Input
        label="Configuration key"
        mono
        required
        data-autofocus
        autoComplete="off"
        spellCheck={false}
        placeholder="e.g. max_upload_size"
        hint="Start with a lowercase letter; use lowercase letters, digits, or underscores (max 64)."
        disabled={isBusy}
        error={errors.key?.message}
        {...register('key')}
      />

      <div className="space-y-1.5">
        <span className="block text-sm font-medium text-text">Type</span>
        <div
          role="radiogroup"
          aria-label="Configuration type"
          className="inline-flex w-full items-center gap-1 rounded-md border border-border bg-bg-secondary p-1"
        >
          {TYPE_OPTIONS.map((option) => {
            const active = selectedType === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={isBusy}
                onClick={() => handleTypeChange(option.value)}
                className={cn(
                  'h-8 flex-1 rounded text-xs font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                  'disabled:cursor-not-allowed disabled:opacity-55',
                  active
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-text-secondary hover:text-text',
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs text-text-secondary">
          Type cannot be changed after creation.
        </p>
      </div>

      <div className="space-y-3 rounded-md border border-border bg-bg-secondary/50 p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-text">Initial values</span>
          {selectedType === 'string' && (
            <span className="text-[11px] text-text-muted">
              Empty strings &amp; whitespace preserved
            </span>
          )}
        </div>

        {ENVIRONMENTS.map((env) => (
          <div key={env} className="space-y-1.5">
            <EnvironmentBadge environment={env} compact />
            <Controller
              control={control}
              name={`values.${env}`}
              render={({ field }) => (
                <ConfigurationValueField
                  type={selectedType}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={isBusy}
                  label={undefined}
                  error={errors.values?.[env]?.message}
                  id={`create-config-${env}`}
                />
              )}
            />
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Textarea
          label="Description"
          rows={2}
          placeholder="Optional note explaining what this setting controls"
          disabled={isBusy}
          error={errors.description?.message}
          {...register('description')}
        />
        <p className="text-right font-mono text-[11px] text-text-muted">
          {descriptionValue.length}/{MAX_DESCRIPTION_LENGTH}
        </p>
      </div>

      <div
        className={cn(
          'space-y-1.5 rounded-md border p-3',
          errors.confirmProduction
            ? 'border-danger-border bg-danger-subtle'
            : 'border-warning-border bg-warning-subtle/60',
        )}
      >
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
            disabled={isBusy}
            aria-invalid={errors.confirmProduction ? 'true' : undefined}
            aria-describedby={errors.confirmProduction ? checkboxErrorId : undefined}
            className="mt-0.5 h-4 w-4 shrink-0 rounded border-border accent-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            {...register('confirmProduction')}
          />
          <span>
            I confirm creating this configuration across Development, Staging, and{' '}
            <strong className="font-semibold">Production</strong>
            {projectName ? ` in ${projectName}` : ''}.
          </span>
        </label>
        {errors.confirmProduction && (
          <p id={checkboxErrorId} role="alert" className="pl-6 text-xs text-danger-text">
            {errors.confirmProduction.message}
          </p>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={isBusy} disabled={isBusy}>
          {isBusy ? 'Creating…' : 'Create configuration'}
        </Button>
      </div>
    </form>
  );
}

export function CreateConfigurationDialog({ open, onClose, projectId, projectName }) {
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!busy}
      title="Create configuration"
      description="Create a typed runtime configuration across all three environments."
      className="max-w-lg"
    >
      {open && projectId && (
        <CreateConfigurationForm
          key={projectId}
          projectId={projectId}
          projectName={projectName}
          onClose={onClose}
          onBusyChange={setBusy}
        />
      )}
    </Dialog>
  );
}
