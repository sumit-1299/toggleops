import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Badge, Button, Dialog, Textarea } from '../../../components/ui/index.js';
import { editSettingDescriptionFormSchema } from '../settingSchemas.js';
import { getSettingErrorMessage } from '../settingUtils.js';
import { useUpdateSettingDescription } from '../useSettings.js';

const MAX_DESCRIPTION_LENGTH = 500;

function EditSettingDescriptionForm({
  projectId,
  projectName,
  setting,
  onClose,
  onBusyChange,
}) {
  const updateMutation = useUpdateSettingDescription(projectId);
  const [formError, setFormError] = useState(null);
  const existingDescription = setting.description ?? '';
  const isFlag = setting.kind === 'feature_flag';

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(editSettingDescriptionFormSchema),
    mode: 'onTouched',
    defaultValues: {
      description: existingDescription,
    },
  });

  const descriptionValue = useWatch({
    control,
    name: 'description',
    defaultValue: existingDescription,
  });

  const trimmedValue = descriptionValue.trim();
  const isOverLimit = trimmedValue.length > MAX_DESCRIPTION_LENGTH;
  const isChanged = trimmedValue !== existingDescription;
  const isBusy = isSubmitting || updateMutation.isPending;

  const onSubmit = async (values) => {
    if (isBusy) return;
    if (values.description === existingDescription) return;
    setFormError(null);
    onBusyChange?.(true);

    try {
      await updateMutation.mutateAsync({
        key: setting.key,
        description: values.description,
      });
      toast.success(
        values.description === '' ? 'Description cleared' : 'Description updated',
        { description: setting.key },
      );
      onClose?.();
    } catch (error) {
      setFormError(getSettingErrorMessage(error, 'description'));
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

      <dl className="space-y-2 rounded-md border border-border bg-bg-secondary p-3.5 text-xs">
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
          <dd>
            <Badge variant="neutral" className="font-mono text-[10px] uppercase">
              {isFlag ? 'Feature flag' : 'Configuration'}
            </Badge>
          </dd>
        </div>
        <div className="flex flex-col gap-1 border-t border-border pt-2">
          <dt className="text-text-secondary">Current description</dt>
          <dd className="break-words text-text">
            {existingDescription || (
              <span className="italic text-text-muted">No description set</span>
            )}
          </dd>
        </div>
      </dl>

      <div className="space-y-1.5">
        <Textarea
          label="Description"
          rows={3}
          data-autofocus
          placeholder="Leave blank to clear description"
          hint="Maximum 500 characters. Does not affect environment values."
          disabled={isBusy}
          error={errors.description?.message}
          {...register('description')}
        />
        <p
          className={`text-right font-mono text-[11px] ${
            isOverLimit ? 'text-danger-text' : 'text-text-muted'
          }`}
        >
          {descriptionValue.length}/{MAX_DESCRIPTION_LENGTH}
        </p>
      </div>

      <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="secondary" disabled={isBusy} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="primary"
          loading={isBusy}
          disabled={isBusy || !isChanged || isOverLimit}
        >
          {isBusy ? 'Saving…' : 'Save description'}
        </Button>
      </div>
    </form>
  );
}

export function EditSettingDescriptionDialog({ target, onClose }) {
  const [busy, setBusy] = useState(false);
  const open = Boolean(target);

  return (
    <Dialog
      open={open}
      onClose={() => {
        if (!busy) onClose?.();
      }}
      dismissible={!busy}
      title="Edit description"
      description="Update or clear the setting description without changing environment values."
    >
      {target && (
        <EditSettingDescriptionForm
          key={`${target.projectId}-${target.setting.key}-${target.setting.updatedAt}`}
          projectId={target.projectId}
          projectName={target.projectName}
          setting={target.setting}
          onClose={onClose}
          onBusyChange={setBusy}
        />
      )}
    </Dialog>
  );
}
