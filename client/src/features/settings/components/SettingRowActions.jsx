import { Pencil, Trash2 } from 'lucide-react';

export function SettingRowActions({
  setting,
  disabled = false,
  onEditDescription,
  onDelete,
}) {
  return (
    <div className="inline-flex items-center gap-1">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onEditDescription(setting)}
        aria-label={`Edit description for ${setting.key}`}
        title="Edit description"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onDelete(setting)}
        aria-label={`Delete ${setting.key}`}
        title="Delete setting"
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-danger-subtle hover:text-danger-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-40"
      >
        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}
