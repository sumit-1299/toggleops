import { useEffect, useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ChevronsUpDown, FolderKanban, Plus } from 'lucide-react';
import { cn } from '../../../lib/utils.js';

export function ProjectSelector({
  projects = [],
  activeProject,
  isLoading = false,
  collapsed = false,
  onCreateProject,
  onSelect,
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);
  const listboxId = useId();
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return undefined;

    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const handleChooseProject = (project) => {
    setOpen(false);
    onSelect?.();
    navigate(`/projects/${project.id}/overview`);
  };

  const handleOpenAll = () => {
    setOpen(false);
    onSelect?.();
    navigate('/dashboard');
  };

  const handleCreate = () => {
    setOpen(false);
    onCreateProject?.();
  };

  const buttonLabel = isLoading
    ? 'Loading projects…'
    : activeProject
      ? activeProject.name
      : 'Select a project';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={`Project selector: ${buttonLabel}`}
        title={collapsed ? buttonLabel : undefined}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          'flex w-full items-center gap-2 rounded-md border border-border bg-surface text-left text-sm text-text transition-colors',
          'hover:border-border-strong hover:bg-surface-hover',
          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
          collapsed ? 'h-9 justify-center px-0' : 'h-9 justify-between px-2.5',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <FolderKanban
            className="h-4 w-4 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          {!collapsed && (
            <span
              className={cn(
                'truncate text-[13px] font-medium',
                activeProject ? 'text-text' : 'text-text-secondary',
              )}
            >
              {buttonLabel}
            </span>
          )}
        </span>
        {!collapsed && (
          <ChevronsUpDown
            className="h-3.5 w-3.5 shrink-0 text-text-secondary"
            aria-hidden="true"
          />
        )}
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label="Projects"
          className={cn(
            'absolute z-30 mt-1.5 w-60 rounded-lg border border-border bg-surface p-1 shadow-sm',
            collapsed
              ? 'left-full top-0 ml-2 mt-0'
              : 'left-0 right-0 w-full min-w-[216px]',
          )}
        >
          <div className="max-h-56 overflow-y-auto py-0.5">
            {isLoading && (
              <p className="px-2.5 py-2 text-xs text-text-secondary">Loading projects…</p>
            )}

            {!isLoading && projects.length === 0 && (
              <p className="px-2.5 py-2 text-xs text-text-secondary">No projects yet.</p>
            )}

            {!isLoading &&
              projects.map((project) => {
                const isSelected = activeProject?.id === project.id;
                return (
                  <button
                    key={project.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleChooseProject(project)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] transition-colors',
                      'focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-focus-ring',
                      isSelected
                        ? 'bg-accent-subtle font-medium text-accent-text'
                        : 'text-text hover:bg-surface-hover',
                    )}
                  >
                    <span className="truncate">{project.name}</span>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
          </div>

          <div className="mt-1 border-t border-border pt-1">
            <button
              type="button"
              onClick={handleOpenAll}
              className="flex w-full items-center rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-focus-ring"
            >
              All projects
            </button>
            <button
              type="button"
              onClick={handleCreate}
              className="flex w-full items-center gap-1.5 rounded-md px-2.5 py-1.5 text-left text-xs font-medium text-accent-text transition-colors hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-focus-ring"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New project
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
