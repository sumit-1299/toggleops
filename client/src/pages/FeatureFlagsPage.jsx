import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Flag, Plus, RotateCw, SearchX } from 'lucide-react';
import { toast } from 'sonner';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  Skeleton,
  ToggleSwitch,
} from '../components/ui/index.js';
import { useProject } from '../features/projects/useProjects.js';
import {
  formatProjectTimestamp,
  getProjectErrorMessage,
} from '../features/projects/projectUtils.js';
import { resolveEnvironmentParam } from '../features/dashboard/dashboardUtils.js';
import { EnvironmentSelector } from '../features/dashboard/components/EnvironmentSelector.jsx';
import {
  useProjectSettings,
  useToggleFeatureFlag,
} from '../features/settings/useSettings.js';
import {
  getSettingErrorMessage,
  resolveSearchParam,
  resolveStateFilterParam,
} from '../features/settings/settingUtils.js';
import { SettingsSearchBar } from '../features/settings/components/SettingsSearchBar.jsx';
import { CreateFeatureFlagDialog } from '../features/settings/components/CreateFeatureFlagDialog.jsx';
import { ProductionConfirmDialog } from '../features/settings/components/ProductionConfirmDialog.jsx';
import { EditSettingDescriptionDialog } from '../features/settings/components/EditSettingDescriptionDialog.jsx';
import { DeleteSettingDialog } from '../features/settings/components/DeleteSettingDialog.jsx';
import { SettingRowActions } from '../features/settings/components/SettingRowActions.jsx';
import { cn } from '../lib/utils.js';

const STATE_OPTIONS = [
  { value: 'all', label: 'All' },
  { value: 'enabled', label: 'Enabled' },
  { value: 'disabled', label: 'Disabled' },
];

const ENV_LIST = ['development', 'staging', 'production'];

const ENV_HIGHLIGHT_CLASSES = {
  development: {
    head: 'bg-info-subtle/60 text-info-text',
    cell: 'bg-info-subtle/25',
  },
  staging: {
    head: 'bg-warning-subtle/60 text-warning-text',
    cell: 'bg-warning-subtle/25',
  },
  production: {
    head: 'bg-danger-subtle/60 text-danger-text',
    cell: 'bg-danger-subtle/25',
  },
};

function FlagsSkeleton() {
  return (
    <Card aria-label="Loading feature flags">
      <div className="divide-y divide-border">
        {[0, 1, 2, 3].map((index) => (
          <div
            key={index}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
          >
            <div className="space-y-2">
              <Skeleton className="h-4 w-40" />
              <Skeleton className="h-3.5 w-60 max-w-full" />
            </div>
            <div className="flex gap-3">
              <Skeleton className="h-6 w-14" />
              <Skeleton className="h-6 w-14" />
              <Skeleton className="h-6 w-14" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function FlagToggleCell({ flag, environment, pendingEnv, onRequestToggle }) {
  const isFlagPending = pendingEnv !== undefined;
  const isThisEnvPending = pendingEnv === environment;
  const checked = flag.values[environment] === true;

  return (
    <div className="inline-flex items-center gap-2">
      <ToggleSwitch
        size="sm"
        checked={checked}
        disabled={isFlagPending}
        onCheckedChange={(nextValue) => onRequestToggle(flag, environment, nextValue)}
        aria-label={`Toggle ${flag.key} in ${environment} (${checked ? 'ON' : 'OFF'})`}
        onLabel="ON"
        offLabel="OFF"
      />
      {isThisEnvPending && (
        <LoadingSpinner size="sm" label={`Updating ${flag.key} in ${environment}…`} />
      )}
    </div>
  );
}

export function FeatureFlagsPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [pendingProduction, setPendingProduction] = useState(null);
  const [descriptionTarget, setDescriptionTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pendingByKey, setPendingByKey] = useState({});
  const inFlightKeysRef = useRef(new Set());

  const [prevProjectId, setPrevProjectId] = useState(projectId);
  if (projectId !== prevProjectId) {
    setPrevProjectId(projectId);
    setCreateOpen(false);
    setPendingProduction(null);
    setDescriptionTarget(null);
    setDeleteTarget(null);
  }

  const environment = resolveEnvironmentParam(searchParams.get('environment'));
  const stateFilter = resolveStateFilterParam(searchParams.get('state'));
  const urlSearch = resolveSearchParam(searchParams.get('search'));

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  const projectQuery = useProject(projectId);
  const flagsQuery = useProjectSettings(projectId, {
    kind: 'feature_flag',
    search: urlSearch,
    environment: stateFilter === 'all' ? null : environment,
    state: stateFilter === 'all' ? null : stateFilter,
  });
  const toggleMutation = useToggleFeatureFlag(projectId);

  const project = projectQuery.data ?? null;
  const flags = flagsQuery.data ?? [];
  const hasActiveFilters = urlSearch !== '' || stateFilter !== 'all';

  const isProjectNotFound =
    projectQuery.isInvalidId ||
    projectQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    projectQuery.error?.status === 404 ||
    flagsQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    flagsQuery.error?.status === 404;

  const isRefreshing = flagsQuery.isFetching || projectQuery.isFetching;

  const activePendingProduction =
    pendingProduction && project && pendingProduction.projectId === projectId
      ? pendingProduction
      : null;

  const activeDescriptionTarget =
    descriptionTarget && project && descriptionTarget.projectId === projectId
      ? descriptionTarget
      : null;

  const activeDeleteTarget =
    deleteTarget && project && deleteTarget.projectId === projectId ? deleteTarget : null;

  const handleOpenDescription = (setting) => {
    if (!project) return;
    if (inFlightKeysRef.current.has(`${projectId}:${setting.key}`)) return;
    setDescriptionTarget({ projectId, projectName: project.name, setting });
  };

  const handleOpenDelete = (setting) => {
    if (!project) return;
    if (inFlightKeysRef.current.has(`${projectId}:${setting.key}`)) return;
    setDeleteTarget({ projectId, projectName: project.name, setting });
  };

  const handleExternalMutationStart = (targetProjectId, key, operation) => {
    const lockKey = `${targetProjectId}:${key}`;
    inFlightKeysRef.current.add(lockKey);
    setPendingByKey((current) => ({ ...current, [lockKey]: operation }));
  };

  const handleExternalMutationEnd = (targetProjectId, key) => {
    const lockKey = `${targetProjectId}:${key}`;
    inFlightKeysRef.current.delete(lockKey);
    setPendingByKey((current) => {
      const next = { ...current };
      delete next[lockKey];
      return next;
    });
  };

  const isProductionMutating = activePendingProduction
    ? pendingByKey[
        `${activePendingProduction.projectId}:${activePendingProduction.flagKey}`
      ] === 'production'
    : false;

  const updateParams = (updates, { replace = false } = {}) => {
    const nextParams = new URLSearchParams(searchParams);

    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === undefined || value === '') {
        nextParams.delete(key);
      } else {
        nextParams.set(key, value);
      }
    }

    setSearchParams(nextParams, { replace });
  };

  const handleEnvironmentChange = (nextEnv) => {
    updateParams({ environment: nextEnv });
  };

  const handleStateChange = (nextState) => {
    updateParams({
      state: nextState === 'all' ? null : nextState,
      environment: nextState === 'all' ? searchParams.get('environment') : environment,
    });
  };

  const handleDebouncedSearch = (nextSearch) => {
    const trimmed = nextSearch.trim();
    if (trimmed === urlSearch) return;
    updateParams({ search: trimmed || null }, { replace: true });
  };

  const handleClearFilters = () => {
    setSearchInput('');
    setPrevUrlSearch('');
    updateParams({ search: null, state: null });
  };

  const handleRefresh = () => {
    if (isRefreshing || isProjectNotFound) return;
    projectQuery.refetch();
    flagsQuery.refetch();
  };

  const executeToggle = async ({
    targetProjectId,
    flagKey,
    targetEnv,
    nextValue,
    confirmProduction,
  }) => {
    if (targetProjectId !== projectId) return;
    const lockKey = `${targetProjectId}:${flagKey}`;
    if (inFlightKeysRef.current.has(lockKey)) return;

    inFlightKeysRef.current.add(lockKey);
    setPendingByKey((current) => ({ ...current, [lockKey]: targetEnv }));

    try {
      await toggleMutation.mutateAsync({
        key: flagKey,
        environment: targetEnv,
        value: nextValue,
        confirmProduction,
      });
      toast.success(`${flagKey} ${nextValue ? 'enabled' : 'disabled'} in ${targetEnv}`);
      if (targetEnv === 'production') {
        setPendingProduction((current) =>
          current?.projectId === targetProjectId && current?.flagKey === flagKey
            ? null
            : current,
        );
      }
    } catch (error) {
      toast.error(`Failed to update ${flagKey}`, {
        description: getSettingErrorMessage(error, 'feature flag'),
      });
      if (targetEnv === 'production') {
        setPendingProduction((current) =>
          current?.projectId === targetProjectId && current?.flagKey === flagKey
            ? null
            : current,
        );
      }
    } finally {
      inFlightKeysRef.current.delete(lockKey);
      setPendingByKey((current) => {
        const next = { ...current };
        delete next[lockKey];
        return next;
      });
    }
  };

  const handleRequestToggle = (flag, targetEnv, nextValue) => {
    const lockKey = `${projectId}:${flag.key}`;
    if (inFlightKeysRef.current.has(lockKey)) return;
    if (typeof nextValue !== 'boolean') return;

    if (targetEnv === 'production') {
      if (!project) return;
      setPendingProduction({
        projectId,
        projectName: project.name,
        flagKey: flag.key,
        currentValue: flag.values.production === true,
        nextValue,
      });
      return;
    }

    executeToggle({
      targetProjectId: projectId,
      flagKey: flag.key,
      targetEnv,
      nextValue,
      confirmProduction: false,
    });
  };

  const handleConfirmProduction = (snapshot) => {
    if (!snapshot || snapshot.projectId !== projectId) {
      setPendingProduction(null);
      return;
    }

    executeToggle({
      targetProjectId: snapshot.projectId,
      flagKey: snapshot.flagKey,
      targetEnv: 'production',
      nextValue: snapshot.nextValue,
      confirmProduction: true,
    });
  };

  const headerActions =
    project && !isProjectNotFound ? (
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={isRefreshing}
          onClick={handleRefresh}
          aria-label="Refresh feature flags"
        >
          <RotateCw
            className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </span>
        </Button>
        <Button
          size="sm"
          variant="primary"
          aria-label="Create feature flag"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Create feature flag</span>
          <span className="sm:hidden">New flag</span>
        </Button>
      </div>
    ) : null;

  return (
    <AppLayout
      activeProjectId={projectId}
      activeProject={project}
      title="Feature Flags"
      headerActions={headerActions}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 rounded-sm text-xs font-medium text-text-secondary transition-colors hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            All projects
          </Link>
        </div>

        {isProjectNotFound && (
          <div className="space-y-4">
            <ErrorState
              title="Project not found"
              message={
                projectQuery.isInvalidId
                  ? 'The project ID in the URL is not valid.'
                  : 'This project does not exist or you do not have access to it.'
              }
              code={projectQuery.isInvalidId ? 'VALIDATION_ERROR' : 'PROJECT_NOT_FOUND'}
            />
            <div className="flex justify-center">
              <Link
                to="/dashboard"
                className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-surface px-3.5 text-sm font-medium text-text shadow-xs transition-colors hover:border-border-strong hover:bg-surface-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to projects
              </Link>
            </div>
          </div>
        )}

        {projectQuery.isError && !isProjectNotFound && (
          <ErrorState
            title="Unable to load project"
            message={getProjectErrorMessage(projectQuery.error, 'load')}
            code={projectQuery.error?.code}
            onRetry={() => projectQuery.refetch()}
            retrying={projectQuery.isFetching}
          />
        )}

        {!isProjectNotFound && !projectQuery.isError && (
          <>
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 lg:flex-row lg:items-end">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-text">
                    Feature Flags
                  </h1>
                  {flagsQuery.isSuccess && (
                    <span className="font-mono text-xs text-text-secondary">
                      {flags.length} {flags.length === 1 ? 'flag' : 'flags'}
                      {hasActiveFilters ? ' matching' : ''}
                    </span>
                  )}
                </div>
                <p className="text-sm text-text-secondary">
                  {project
                    ? `Toggle boolean availability for ${project.name} across all three environments.`
                    : 'Toggle boolean availability across development, staging, and production.'}
                </p>
              </div>

              <div className="shrink-0">
                <EnvironmentSelector
                  value={environment}
                  onChange={handleEnvironmentChange}
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <SettingsSearchBar
                value={searchInput}
                onChange={setSearchInput}
                onDebouncedChange={handleDebouncedSearch}
                placeholder="Search flag keys…"
                ariaLabel="Search feature flags by key"
              />

              <div className="flex flex-wrap items-center gap-2.5">
                <div
                  role="group"
                  aria-label="Filter by state"
                  className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-secondary p-1"
                >
                  {STATE_OPTIONS.map((option) => {
                    const isActive = stateFilter === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        aria-pressed={isActive}
                        onClick={() => handleStateChange(option.value)}
                        className={cn(
                          'h-7 rounded-md px-2.5 text-xs font-medium transition-colors',
                          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                          isActive
                            ? 'bg-surface text-text shadow-xs'
                            : 'text-text-secondary hover:text-text',
                        )}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>

                {hasActiveFilters && (
                  <Button size="sm" variant="ghost" onClick={handleClearFilters}>
                    Clear filters
                  </Button>
                )}
              </div>
            </div>

            {flagsQuery.isPending && <FlagsSkeleton />}

            {flagsQuery.isError && !isProjectNotFound && (
              <ErrorState
                title="Unable to load feature flags"
                message={getSettingErrorMessage(flagsQuery.error, 'feature flags')}
                code={flagsQuery.error?.code}
                onRetry={() => flagsQuery.refetch()}
                retrying={flagsQuery.isFetching}
              />
            )}

            {flagsQuery.isSuccess && flags.length === 0 && (
              <EmptyState
                icon={hasActiveFilters ? SearchX : Flag}
                title={
                  hasActiveFilters ? 'No matching feature flags' : 'No feature flags yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try a different key search or state filter.'
                    : 'Create your first feature flag to start toggling availability across environments.'
                }
                action={
                  hasActiveFilters ? (
                    <Button size="sm" variant="secondary" onClick={handleClearFilters}>
                      Clear filters
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setCreateOpen(true)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Create feature flag
                    </Button>
                  )
                }
              />
            )}

            {flagsQuery.isSuccess && flags.length > 0 && (
              <>
                <Card className="hidden overflow-hidden md:block">
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead className="border-b border-border bg-bg-secondary text-xs font-medium text-text-secondary">
                        <tr>
                          <th scope="col" className="px-4 py-3">
                            Key
                          </th>
                          <th scope="col" className="px-4 py-3">
                            Description
                          </th>
                          {ENV_LIST.map((env) => (
                            <th
                              key={env}
                              scope="col"
                              className={cn(
                                'px-4 py-3 text-center font-mono text-[11px] whitespace-nowrap uppercase',
                                environment === env && ENV_HIGHLIGHT_CLASSES[env].head,
                              )}
                            >
                              {env === 'development'
                                ? 'Dev'
                                : env === 'production'
                                  ? 'Prod'
                                  : 'Staging'}
                            </th>
                          ))}
                          <th
                            scope="col"
                            className="px-4 py-3 text-right whitespace-nowrap"
                          >
                            Updated
                          </th>
                          <th
                            scope="col"
                            className="px-4 py-3 text-right whitespace-nowrap"
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {flags.map((flag) => (
                          <tr
                            key={flag.id}
                            className="transition-colors hover:bg-surface-hover/60"
                          >
                            <td className="max-w-[220px] px-4 py-3.5 align-top">
                              <code className="font-mono text-[13px] font-medium break-all text-text">
                                {flag.key}
                              </code>
                            </td>
                            <td className="max-w-[260px] px-4 py-3.5 align-top text-xs leading-relaxed text-text-secondary">
                              {flag.description || '—'}
                            </td>
                            {ENV_LIST.map((env) => (
                              <td
                                key={env}
                                className={cn(
                                  'px-4 py-3.5 text-center align-top',
                                  environment === env && ENV_HIGHLIGHT_CLASSES[env].cell,
                                )}
                              >
                                <FlagToggleCell
                                  flag={flag}
                                  environment={env}
                                  pendingEnv={pendingByKey[`${projectId}:${flag.key}`]}
                                  onRequestToggle={handleRequestToggle}
                                />
                              </td>
                            ))}
                            <td className="px-4 py-3.5 text-right align-top font-mono text-[11px] whitespace-nowrap text-text-muted">
                              {formatProjectTimestamp(flag.updatedAt)}
                            </td>
                            <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                              <SettingRowActions
                                setting={flag}
                                disabled={
                                  pendingByKey[`${projectId}:${flag.key}`] !== undefined
                                }
                                onEditDescription={handleOpenDescription}
                                onDelete={handleOpenDelete}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>

                <div className="space-y-3 md:hidden" aria-label="Feature flags list">
                  {flags.map((flag) => (
                    <Card key={flag.id}>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <code className="block font-mono text-[13px] font-medium break-all text-text">
                              {flag.key}
                            </code>
                            <p className="text-xs leading-relaxed text-text-secondary">
                              {flag.description || 'No description provided.'}
                            </p>
                          </div>
                          <SettingRowActions
                            setting={flag}
                            disabled={
                              pendingByKey[`${projectId}:${flag.key}`] !== undefined
                            }
                            onEditDescription={handleOpenDescription}
                            onDelete={handleOpenDelete}
                          />
                        </div>

                        <div className="space-y-2 border-t border-border pt-3">
                          {ENV_LIST.map((env) => (
                            <div
                              key={env}
                              className={cn(
                                'flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2',
                                environment === env && ENV_HIGHLIGHT_CLASSES[env].cell,
                              )}
                            >
                              <span className="font-mono text-[11px] text-text-muted uppercase">
                                {env === 'development'
                                  ? 'Dev'
                                  : env === 'production'
                                    ? 'Prod'
                                    : 'Staging'}
                              </span>
                              <FlagToggleCell
                                flag={flag}
                                environment={env}
                                pendingEnv={pendingByKey[`${projectId}:${flag.key}`]}
                                onRequestToggle={handleRequestToggle}
                              />
                            </div>
                          ))}
                        </div>

                        <p className="font-mono text-[11px] text-text-muted">
                          Updated {formatProjectTimestamp(flag.updatedAt)}
                        </p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      <CreateFeatureFlagDialog
        open={createOpen && Boolean(project)}
        onClose={() => setCreateOpen(false)}
        projectId={projectId}
        projectName={project?.name}
      />

      <ProductionConfirmDialog
        pending={activePendingProduction}
        isPending={isProductionMutating}
        onCancel={() => {
          if (!isProductionMutating) setPendingProduction(null);
        }}
        onConfirm={handleConfirmProduction}
      />

      <EditSettingDescriptionDialog
        target={activeDescriptionTarget}
        onClose={() => setDescriptionTarget(null)}
      />

      <DeleteSettingDialog
        target={activeDeleteTarget}
        onClose={() => setDeleteTarget(null)}
        onMutationStart={(targetProjectId, key) =>
          handleExternalMutationStart(targetProjectId, key, 'delete')
        }
        onMutationEnd={handleExternalMutationEnd}
      />
    </AppLayout>
  );
}
