import { useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  Pencil,
  Plus,
  RotateCw,
  SearchX,
  SlidersHorizontal,
} from 'lucide-react';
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
} from '../components/ui/index.js';
import { useProject } from '../features/projects/useProjects.js';
import {
  formatProjectTimestamp,
  getProjectErrorMessage,
} from '../features/projects/projectUtils.js';
import {
  useProjectSettings,
  useUpdateConfigurationValue,
} from '../features/settings/useSettings.js';
import {
  getSettingErrorMessage,
  resolveSearchParam,
} from '../features/settings/settingUtils.js';
import { SettingsSearchBar } from '../features/settings/components/SettingsSearchBar.jsx';
import {
  SettingTypeBadge,
  SettingValueDisplay,
} from '../features/settings/components/SettingValueDisplay.jsx';
import { CreateConfigurationDialog } from '../features/settings/components/CreateConfigurationDialog.jsx';
import { EditConfigurationValueDialog } from '../features/settings/components/EditConfigurationValueDialog.jsx';
import { ProductionConfirmDialog } from '../features/settings/components/ProductionConfirmDialog.jsx';
import { EditSettingDescriptionDialog } from '../features/settings/components/EditSettingDescriptionDialog.jsx';
import { DeleteSettingDialog } from '../features/settings/components/DeleteSettingDialog.jsx';
import { SettingRowActions } from '../features/settings/components/SettingRowActions.jsx';
import { cn } from '../lib/utils.js';

const ENV_LIST = ['development', 'staging', 'production'];

function formatEnvShort(env) {
  if (env === 'development') return 'Dev';
  if (env === 'production') return 'Prod';
  return 'Staging';
}

function ConfigurationsSkeleton() {
  return (
    <Card aria-label="Loading configurations">
      <div className="divide-y divide-border">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="space-y-3 px-5 py-4">
            <div className="flex items-center gap-2">
              <Skeleton className="h-4 w-44" />
              <Skeleton className="h-5 w-16" />
            </div>
            <Skeleton className="h-3.5 w-64 max-w-full" />
            <div className="grid grid-cols-3 gap-3">
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
              <Skeleton className="h-6 w-full" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}

function ConfigValueCell({ config, environment, pendingEnv, onEdit }) {
  const isConfigPending = pendingEnv !== undefined;
  const isThisEnvPending = pendingEnv === environment;

  return (
    <div className="flex max-w-full items-start justify-between gap-1.5">
      <div className="min-w-0 flex-1">
        <SettingValueDisplay value={config.values[environment]} type={config.type} />
      </div>
      {isThisEnvPending ? (
        <LoadingSpinner
          size="sm"
          label={`Updating ${config.key} in ${environment}…`}
          className="mt-0.5 shrink-0"
        />
      ) : (
        <button
          type="button"
          disabled={isConfigPending}
          onClick={() => onEdit(config, environment)}
          aria-label={`Edit ${config.key} in ${environment}`}
          title={`Edit ${environment} value`}
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-text-muted transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function ConfigurationsPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [editError, setEditError] = useState(null);
  const [pendingProduction, setPendingProduction] = useState(null);
  const [descriptionTarget, setDescriptionTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [pendingByKey, setPendingByKey] = useState({});
  const inFlightKeysRef = useRef(new Set());

  const [prevProjectId, setPrevProjectId] = useState(projectId);
  if (projectId !== prevProjectId) {
    setPrevProjectId(projectId);
    setCreateOpen(false);
    setEditTarget(null);
    setEditError(null);
    setPendingProduction(null);
    setDescriptionTarget(null);
    setDeleteTarget(null);
  }

  const urlSearch = resolveSearchParam(searchParams.get('search'));

  const [searchInput, setSearchInput] = useState(urlSearch);
  const [prevUrlSearch, setPrevUrlSearch] = useState(urlSearch);
  if (urlSearch !== prevUrlSearch) {
    setPrevUrlSearch(urlSearch);
    setSearchInput(urlSearch);
  }

  const projectQuery = useProject(projectId);
  const configsQuery = useProjectSettings(projectId, {
    kind: 'configuration',
    search: urlSearch,
  });
  const updateMutation = useUpdateConfigurationValue(projectId);

  const project = projectQuery.data ?? null;
  const configs = configsQuery.data ?? [];
  const hasActiveFilters = urlSearch !== '';

  const isProjectNotFound =
    projectQuery.isInvalidId ||
    projectQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    projectQuery.error?.status === 404 ||
    configsQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    configsQuery.error?.status === 404;

  const isRefreshing = configsQuery.isFetching || projectQuery.isFetching;

  const activeEditTarget =
    editTarget && project && editTarget.projectId === projectId ? editTarget : null;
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

  const isEditMutating = activeEditTarget
    ? pendingByKey[`${activeEditTarget.projectId}:${activeEditTarget.setting.key}`] ===
      activeEditTarget.environment
    : false;
  const isProductionMutating = activePendingProduction
    ? pendingByKey[
        `${activePendingProduction.projectId}:${activePendingProduction.settingKey}`
      ] === 'production'
    : false;

  const updateSearch = (nextSearch) => {
    const trimmed = nextSearch.trim();
    if (trimmed === urlSearch) return;
    const nextParams = new URLSearchParams(searchParams);
    if (trimmed === '') {
      nextParams.delete('search');
    } else {
      nextParams.set('search', trimmed);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleClearSearch = () => {
    setSearchInput('');
    setPrevUrlSearch('');
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('search');
    setSearchParams(nextParams, { replace: true });
  };

  const handleRefresh = () => {
    if (isRefreshing || isProjectNotFound) return;
    projectQuery.refetch();
    configsQuery.refetch();
  };

  const handleOpenEdit = (config, environment) => {
    if (!project) return;
    const lockKey = `${projectId}:${config.key}`;
    if (inFlightKeysRef.current.has(lockKey)) return;
    setEditError(null);
    setEditTarget({
      projectId,
      projectName: project.name,
      setting: config,
      environment,
    });
  };

  const executeValueUpdate = async ({
    targetProjectId,
    settingKey,
    settingType,
    targetEnv,
    nextValue,
    confirmProduction,
  }) => {
    if (targetProjectId !== projectId) return;
    const lockKey = `${targetProjectId}:${settingKey}`;
    if (inFlightKeysRef.current.has(lockKey)) return;

    inFlightKeysRef.current.add(lockKey);
    setPendingByKey((current) => ({ ...current, [lockKey]: targetEnv }));

    try {
      await updateMutation.mutateAsync({
        key: settingKey,
        environment: targetEnv,
        value: nextValue,
        type: settingType,
        confirmProduction,
      });
      toast.success(`Updated ${settingKey} in ${targetEnv}`);
      if (targetEnv === 'production') {
        setPendingProduction((current) =>
          current?.projectId === targetProjectId && current?.settingKey === settingKey
            ? null
            : current,
        );
      } else {
        setEditTarget((current) =>
          current?.projectId === targetProjectId && current?.setting?.key === settingKey
            ? null
            : current,
        );
        setEditError(null);
      }
    } catch (error) {
      const message = getSettingErrorMessage(error, 'configuration');
      if (targetEnv === 'production') {
        toast.error(`Failed to update ${settingKey}`, { description: message });
        setPendingProduction((current) =>
          current?.projectId === targetProjectId && current?.settingKey === settingKey
            ? null
            : current,
        );
      } else {
        setEditError(message);
        toast.error(`Failed to update ${settingKey}`, { description: message });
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

  const handleSubmitEditValue = (target, nextValue) => {
    if (!target || target.projectId !== projectId) {
      setEditTarget(null);
      return;
    }

    if (target.environment === 'production') {
      setEditTarget(null);
      setEditError(null);
      setPendingProduction({
        projectId: target.projectId,
        projectName: target.projectName,
        settingKey: target.setting.key,
        kind: 'configuration',
        type: target.setting.type,
        currentValue: target.setting.values.production,
        nextValue,
      });
      return;
    }

    executeValueUpdate({
      targetProjectId: target.projectId,
      settingKey: target.setting.key,
      settingType: target.setting.type,
      targetEnv: target.environment,
      nextValue,
      confirmProduction: false,
    });
  };

  const handleConfirmProduction = (snapshot) => {
    if (!snapshot || snapshot.projectId !== projectId) {
      setPendingProduction(null);
      return;
    }

    executeValueUpdate({
      targetProjectId: snapshot.projectId,
      settingKey: snapshot.settingKey,
      settingType: snapshot.type,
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
          aria-label="Refresh configurations"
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
          aria-label="Create configuration"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Create configuration</span>
          <span className="sm:hidden">New config</span>
        </Button>
      </div>
    ) : null;

  return (
    <AppLayout
      activeProjectId={projectId}
      activeProject={project}
      title="Configurations"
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
            <div className="space-y-1 border-b border-border pb-5">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-text">
                  Configurations
                </h1>
                {configsQuery.isSuccess && (
                  <span className="font-mono text-xs text-text-secondary">
                    {configs.length} {configs.length === 1 ? 'setting' : 'settings'}
                    {hasActiveFilters ? ' matching' : ''}
                  </span>
                )}
              </div>
              <p className="text-sm text-text-secondary">
                {project
                  ? `Manage typed boolean, number, and string values for ${project.name}.`
                  : 'Manage typed boolean, number, and string configuration values across environments.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <SettingsSearchBar
                value={searchInput}
                onChange={setSearchInput}
                onDebouncedChange={updateSearch}
                placeholder="Search configuration keys…"
                ariaLabel="Search configurations by key"
              />

              {hasActiveFilters && (
                <Button size="sm" variant="ghost" onClick={handleClearSearch}>
                  Clear search
                </Button>
              )}
            </div>

            {configsQuery.isPending && <ConfigurationsSkeleton />}

            {configsQuery.isError && !isProjectNotFound && (
              <ErrorState
                title="Unable to load configurations"
                message={getSettingErrorMessage(configsQuery.error, 'configurations')}
                code={configsQuery.error?.code}
                onRetry={() => configsQuery.refetch()}
                retrying={configsQuery.isFetching}
              />
            )}

            {configsQuery.isSuccess && configs.length === 0 && (
              <EmptyState
                icon={hasActiveFilters ? SearchX : SlidersHorizontal}
                title={
                  hasActiveFilters
                    ? 'No matching configurations'
                    : 'No configurations yet'
                }
                description={
                  hasActiveFilters
                    ? 'Try a different key search term.'
                    : 'Create your first typed configuration to manage values across environments.'
                }
                action={
                  hasActiveFilters ? (
                    <Button size="sm" variant="secondary" onClick={handleClearSearch}>
                      Clear search
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => setCreateOpen(true)}
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Create configuration
                    </Button>
                  )
                }
              />
            )}

            {configsQuery.isSuccess && configs.length > 0 && (
              <>
                <Card className="hidden overflow-hidden lg:block">
                  <div className="overflow-x-auto">
                    <table className="w-full table-fixed border-collapse text-left text-sm">
                      <thead className="border-b border-border bg-bg-secondary text-xs font-medium text-text-secondary">
                        <tr>
                          <th scope="col" className="w-[15%] px-4 py-3">
                            Key
                          </th>
                          <th scope="col" className="w-[8%] px-4 py-3">
                            Type
                          </th>
                          <th scope="col" className="w-[16%] px-4 py-3">
                            Description
                          </th>
                          <th
                            scope="col"
                            className="w-[14%] px-4 py-3 font-mono text-[11px] uppercase"
                          >
                            Dev
                          </th>
                          <th
                            scope="col"
                            className="w-[14%] px-4 py-3 font-mono text-[11px] uppercase"
                          >
                            Staging
                          </th>
                          <th
                            scope="col"
                            className="w-[14%] px-4 py-3 font-mono text-[11px] uppercase"
                          >
                            Prod
                          </th>
                          <th
                            scope="col"
                            className="w-[11%] px-4 py-3 text-right whitespace-nowrap"
                          >
                            Updated
                          </th>
                          <th
                            scope="col"
                            className="w-[8%] px-4 py-3 text-right whitespace-nowrap"
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {configs.map((config) => (
                          <tr
                            key={config.id}
                            className="transition-colors hover:bg-surface-hover/60"
                          >
                            <td className="px-4 py-3.5 align-top">
                              <code className="block font-mono text-[13px] font-medium break-all text-text">
                                {config.key}
                              </code>
                            </td>
                            <td className="px-4 py-3.5 align-top">
                              <SettingTypeBadge type={config.type} />
                            </td>
                            <td className="px-4 py-3.5 align-top text-xs leading-relaxed break-words text-text-secondary">
                              {config.description || '—'}
                            </td>
                            {ENV_LIST.map((env) => (
                              <td key={env} className="px-4 py-3.5 align-top">
                                <ConfigValueCell
                                  config={config}
                                  environment={env}
                                  pendingEnv={pendingByKey[`${projectId}:${config.key}`]}
                                  onEdit={handleOpenEdit}
                                />
                              </td>
                            ))}
                            <td className="px-4 py-3.5 text-right align-top font-mono text-[11px] text-text-muted">
                              {formatProjectTimestamp(config.updatedAt)}
                            </td>
                            <td className="px-4 py-3.5 text-right align-top whitespace-nowrap">
                              <SettingRowActions
                                setting={config}
                                disabled={
                                  pendingByKey[`${projectId}:${config.key}`] !== undefined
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

                <div className="space-y-3 lg:hidden" aria-label="Configurations list">
                  {configs.map((config) => (
                    <Card key={config.id}>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <code className="min-w-0 flex-1 font-mono text-[13px] font-medium break-all text-text">
                            {config.key}
                          </code>
                          <div className="flex items-center gap-1.5">
                            <SettingTypeBadge type={config.type} />
                            <SettingRowActions
                              setting={config}
                              disabled={
                                pendingByKey[`${projectId}:${config.key}`] !== undefined
                              }
                              onEditDescription={handleOpenDescription}
                              onDelete={handleOpenDelete}
                            />
                          </div>
                        </div>

                        <p className="text-xs leading-relaxed break-words text-text-secondary">
                          {config.description || 'No description provided.'}
                        </p>

                        <div className="space-y-2 border-t border-border pt-3">
                          {ENV_LIST.map((env) => (
                            <div
                              key={env}
                              className="flex flex-wrap items-start justify-between gap-2 text-xs"
                            >
                              <span className="shrink-0 pt-0.5 font-mono text-[11px] text-text-muted uppercase">
                                {formatEnvShort(env)}
                              </span>
                              <div className="min-w-0 flex-1 sm:max-w-[75%]">
                                <ConfigValueCell
                                  config={config}
                                  environment={env}
                                  pendingEnv={pendingByKey[`${projectId}:${config.key}`]}
                                  onEdit={handleOpenEdit}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <p className="font-mono text-[11px] text-text-muted">
                          Updated {formatProjectTimestamp(config.updatedAt)}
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

      <CreateConfigurationDialog
        open={createOpen && Boolean(project)}
        onClose={() => setCreateOpen(false)}
        projectId={projectId}
        projectName={project?.name}
      />

      <EditConfigurationValueDialog
        target={activeEditTarget}
        isPending={isEditMutating}
        formError={editError}
        onClearError={() => setEditError(null)}
        onCancel={() => {
          if (!isEditMutating) {
            setEditTarget(null);
            setEditError(null);
          }
        }}
        onSubmitValue={handleSubmitEditValue}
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
