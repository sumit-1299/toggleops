import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Info } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Dialog,
  EnvironmentBadge,
  Input,
  Textarea,
} from '../../../components/ui/index.js';
import { createFeatureFlagFormSchema } from '../settingSchemas.js';
import { getSettingErrorMessage } from '../settingUtils.js';
import { useCreateFeatureFlag } from '../useSettings.js';
import { cn } from '../../../lib/utils.js';

const MAX_DESCRIPTION_LENGTH = 500;

function CreateFeatureFlagForm({ projectId, projectName, onClose, onBusyChange }) {
  const checkboxId = useId();
  const checkboxErrorId = `${checkboxId}-error`;
  const createMutation = useCreateFeatureFlag(projectId);
  const [formError, setFormError] = useState(null);

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createFeatureFlagFormSchema),
    mode: 'onTouched',
    defaultValues: {
      key: '',
      description: '',
      confirmProduction: false,
    },
  });

  const descriptionValue = useWatch({ control, name: 'description', defaultValue: '' });
  const isBusy = isSubmitting || createMutation.isPending;

  const onSubmit = async (values) => {
    if (isBusy || values.confirmProduction !== true) return;
    setFormError(null);
    onBusyChange?.(true);

    try {
      const created = await createMutation.mutateAsync({
        key: values.key,
        description: values.description,
        confirmProduction: true,
      });
      toast.success('Feature flag created', {
        description: `${created.key} is initialized OFF in all environments.`,
      });
      onClose?.();
    } catch (error) {
      setFormError(getSettingErrorMessage(error, 'feature flag'));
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

      <div className="flex items-start gap-2.5 rounded-md border border-border bg-bg-secondary px-3.5 py-2.5 text-xs leading-relaxed text-text-secondary">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
        <div className="space-y-1.5">
          <p>
            New feature flags are initialized to{' '}
            <code className="font-mono text-text">OFF</code> in all three environments
            {projectName ? ` for ${projectName}` : ''}.
          </p>
          <div className="flex flex-wrap gap-1.5">
            <EnvironmentBadge environment="development" compact />
            <EnvironmentBadge environment="staging" compact />
            <EnvironmentBadge environment="production" compact />
          </div>
        </div>
      </div>

      <Input
        label="Flag key"
        mono
        required
        data-autofocus
        autoComplete="off"
        spellCheck={false}
        placeholder="e.g. dark_mode"
        hint="Start with a lowercase letter; use lowercase letters, digits, or underscores (max 64)."
        disabled={isBusy}
        error={errors.key?.message}
        {...register('key')}
      />

      <div className="space-y-1.5">
        <Textarea
          label="Description"
          rows={3}
          placeholder="Optional note explaining what this flag controls"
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
            I confirm creating this feature flag across Development, Staging, and{' '}
            <strong className="font-semibold">Production</strong>.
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
          {isBusy ? 'Creating…' : 'Create feature flag'}
        </Button>
      </div>
    </form>
  );
}

export function CreateFeatureFlagDialog({ open, onClose, projectId, projectName }) {
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!busy}
      title="Create feature flag"
      description="Register a new boolean feature flag for this project."
    >
      {open && projectId && (
        <CreateFeatureFlagForm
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
