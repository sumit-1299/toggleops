import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Button, Dialog, Input, Textarea } from '../../../components/ui/index.js';
import {
  MAX_PROJECT_DESCRIPTION_LENGTH,
  createProjectFormSchema,
  editProjectFormSchema,
} from '../projectSchemas.js';
import { getProjectErrorMessage } from '../projectUtils.js';
import { useCreateProject, useUpdateProject } from '../useProjects.js';

function ProjectDialogForm({ mode, project, onClose, onSuccess, onBusyChange }) {
  const isEdit = mode === 'edit';
  const createMutation = useCreateProject();
  const updateMutation = useUpdateProject();
  const [formError, setFormError] = useState(null);

  const initialName = isEdit ? (project?.name ?? '') : '';
  const initialDescription = isEdit ? (project?.description ?? '') : '';

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isEdit ? editProjectFormSchema : createProjectFormSchema),
    mode: 'onTouched',
    defaultValues: {
      name: initialName,
      description: initialDescription,
    },
  });

  const nameValue = useWatch({ control, name: 'name', defaultValue: initialName });
  const descriptionValue = useWatch({
    control,
    name: 'description',
    defaultValue: initialDescription,
  });

  const hasChanges = isEdit
    ? nameValue.trim() !== initialName || descriptionValue.trim() !== initialDescription
    : true;

  const isBusy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  const onSubmit = async (values) => {
    if (isBusy) return;
    setFormError(null);
    onBusyChange?.(true);

    try {
      if (isEdit) {
        if (!project?.id) return;
        const updates = {};
        if (values.name !== initialName) {
          updates.name = values.name;
        }
        if (values.description !== initialDescription) {
          updates.description = values.description;
        }

        if (Object.keys(updates).length === 0) {
          return;
        }

        const updated = await updateMutation.mutateAsync({
          projectId: project.id,
          updates,
        });
        toast.success('Project updated');
        onSuccess?.(updated);
        onClose?.();
      } else {
        const created = await createMutation.mutateAsync({
          name: values.name,
          description: values.description,
        });
        toast.success('Project created', {
          description: `${created.name} is ready.`,
        });
        onSuccess?.(created);
        onClose?.();
      }
    } catch (error) {
      setFormError(getProjectErrorMessage(error, isEdit ? 'update' : 'create'));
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
        label="Project name"
        required
        data-autofocus
        autoComplete="off"
        placeholder="e.g. Web Checkout"
        disabled={isBusy}
        error={errors.name?.message}
        {...register('name')}
      />

      <div className="space-y-1.5">
        <Textarea
          label="Description"
          rows={3}
          placeholder="Optional summary of the service or application"
          disabled={isBusy}
          error={errors.description?.message}
          {...register('description')}
        />
        <p className="text-right font-mono text-[11px] text-text-muted">
          {descriptionValue.length}/{MAX_PROJECT_DESCRIPTION_LENGTH}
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
          disabled={isBusy || (isEdit && !hasChanges)}
        >
          {isEdit
            ? isBusy
              ? 'Saving…'
              : 'Save changes'
            : isBusy
              ? 'Creating…'
              : 'Create project'}
        </Button>
      </div>
    </form>
  );
}

export function ProjectDialog({ open, onClose, mode = 'create', project, onSuccess }) {
  const isEdit = mode === 'edit';
  const [busy, setBusy] = useState(false);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!busy}
      title={isEdit ? 'Edit project' : 'Create project'}
      description={
        isEdit
          ? 'Update the project name or description.'
          : 'Projects isolate flags and configurations across development, staging, and production.'
      }
    >
      {open && (
        <ProjectDialogForm
          key={`${mode}-${project?.id ?? 'new'}-${project?.updatedAt ?? ''}`}
          mode={mode}
          project={project}
          onClose={onClose}
          onSuccess={onSuccess}
          onBusyChange={setBusy}
        />
      )}
    </Dialog>
  );
}
