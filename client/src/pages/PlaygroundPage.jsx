import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Pause,
  Play,
  RotateCw,
  Trash2,
  WifiOff,
} from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import {
  Button,
  Card,
  CardContent,
  EnvironmentBadge,
  ErrorState,
  Skeleton,
} from '../components/ui/index.js';
import { useProject } from '../features/projects/useProjects.js';
import { getProjectErrorMessage } from '../features/projects/projectUtils.js';
import { EnvironmentSelector } from '../features/dashboard/components/EnvironmentSelector.jsx';
import {
  formatExactTimestamp,
  formatRelativeTime,
  resolveEnvironmentParam,
} from '../features/dashboard/dashboardUtils.js';
import { usePlaygroundConfig } from '../features/playground/usePlaygroundConfig.js';
import { getPlaygroundErrorMessage } from '../features/playground/playgroundUtils.js';
import { SourceStatusBadge } from '../features/playground/components/SourceStatusBadge.jsx';
import { ConsumerCheckoutPreview } from '../features/playground/components/ConsumerCheckoutPreview.jsx';
import { ConfigInspector } from '../features/playground/components/ConfigInspector.jsx';
import { cn } from '../lib/utils.js';

function PlaygroundSkeleton() {
  return (
    <div aria-label="Loading consumer playground" className="grid gap-5 xl:grid-cols-2">
      <Card>
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-8 w-36" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
      <Card>
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-44 w-full" />
        </CardContent>
      </Card>
    </div>
  );
}

export function PlaygroundPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const environment = resolveEnvironmentParam(searchParams.get('environment'));

  const projectQuery = useProject(projectId);
  const playground = usePlaygroundConfig(projectId, environment);

  const project = projectQuery.data ?? null;

  const isProjectAccessError =
    projectQuery.isInvalidId ||
    projectQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    projectQuery.error?.status === 404 ||
    projectQuery.error?.status === 403 ||
    playground.error?.code === 'PROJECT_NOT_FOUND' ||
    playground.error?.status === 404 ||
    playground.error?.status === 403;

  const isConfigHardError = playground.source === 'error' && !isProjectAccessError;

  const handleEnvironmentChange = (nextEnv) => {
    if (nextEnv === environment && searchParams.get('environment') === nextEnv) {
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('environment', nextEnv);
    setSearchParams(nextParams);
  };

  const pollStatusLabel = playground.simulatedOutage
    ? 'Outage simulated'
    : playground.paused
      ? 'Polling paused'
      : `Polling every ${playground.pollIntervalMs / 1000}s`;

  const lastSyncedExact = playground.lastSyncedAt
    ? formatExactTimestamp(playground.lastSyncedAt)
    : null;
  const lastSyncedRelative = playground.lastSyncedAt
    ? formatRelativeTime(playground.lastSyncedAt)
    : null;

  const headerActions =
    !isProjectAccessError && !projectQuery.isError ? (
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={playground.isFetching || playground.simulatedOutage}
          onClick={playground.refresh}
          aria-label="Refresh configuration"
        >
          <RotateCw
            className={cn('h-3.5 w-3.5', playground.isFetching && 'animate-spin')}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {playground.isFetching ? 'Refreshing…' : 'Refresh'}
          </span>
        </Button>

        <Button
          size="sm"
          variant="secondary"
          onClick={playground.togglePaused}
          aria-pressed={playground.paused}
          aria-label={playground.paused ? 'Resume polling' : 'Pause polling'}
        >
          {playground.paused ? (
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Pause className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span className="hidden sm:inline">
            {playground.paused ? 'Resume' : 'Pause'}
          </span>
        </Button>
      </div>
    ) : null;

  return (
    <AppLayout
      activeProjectId={projectId}
      activeProject={project}
      title="Consumer Playground"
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

          <div className="flex flex-wrap items-center gap-2">
            <SourceStatusBadge source={playground.source} />
            <span className="font-mono text-[11px] text-text-secondary">
              {pollStatusLabel}
            </span>
          </div>
        </div>

        {isProjectAccessError && (
          <div className="space-y-4">
            <ErrorState
              title={
                projectQuery.error?.status === 403 || playground.error?.status === 403
                  ? 'Access denied'
                  : 'Project not found'
              }
              message={
                projectQuery.isInvalidId
                  ? 'The project ID in the URL is not valid.'
                  : projectQuery.error?.status === 403 || playground.error?.status === 403
                    ? 'You do not have permission to access this project configuration.'
                    : 'This project does not exist or you do not have access to it.'
              }
              code={
                projectQuery.isInvalidId
                  ? 'VALIDATION_ERROR'
                  : (playground.error?.code ??
                    projectQuery.error?.code ??
                    'PROJECT_NOT_FOUND')
              }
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

        {projectQuery.isError && !isProjectAccessError && (
          <ErrorState
            title="Unable to load project"
            message={getProjectErrorMessage(projectQuery.error, 'load')}
            code={projectQuery.error?.code}
            onRetry={() => projectQuery.refetch()}
            retrying={projectQuery.isFetching}
          />
        )}

        {!isProjectAccessError && !projectQuery.isError && (
          <>
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 lg:flex-row lg:items-end">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="text-2xl font-semibold tracking-tight text-text">
                    Consumer Playground
                  </h1>
                  <EnvironmentBadge environment={environment} />
                </div>
                <p className="max-w-2xl text-sm text-text-secondary">
                  {project
                    ? `Read-only runtime preview polling ${project.name} with automatic fallback.`
                    : 'Read-only runtime preview with automatic polling and outage fallback.'}
                </p>
              </div>

              <div className="shrink-0">
                <EnvironmentSelector
                  value={environment}
                  onChange={handleEnvironmentChange}
                />
              </div>
            </div>

            <Card>
              <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-text">Last synced:</span>
                    {playground.lastSyncedAt ? (
                      <time
                        dateTime={playground.lastSyncedAt}
                        title={lastSyncedExact}
                        className="font-mono text-[11px] text-text"
                      >
                        {lastSyncedRelative} ({lastSyncedExact})
                      </time>
                    ) : (
                      <span className="font-mono text-[11px] text-text-muted">Never</span>
                    )}
                  </div>

                  {playground.hasCachedSnapshot && (
                    <span className="font-mono text-[11px] text-text-muted">
                      In-memory snapshot cached for {environment}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant={playground.simulatedOutage ? 'danger' : 'secondary'}
                    onClick={playground.toggleSimulatedOutage}
                    aria-pressed={playground.simulatedOutage}
                  >
                    <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {playground.simulatedOutage
                        ? 'Stop outage simulation'
                        : 'Simulate API outage'}
                    </span>
                  </Button>

                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={!playground.hasCachedSnapshot}
                    onClick={playground.clearCachedSnapshot}
                    title="Clear only the current environment snapshot to demonstrate cold-start Defaults fallback"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Clear cached snapshot</span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {playground.justRecovered && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg border border-accent/30 bg-accent-subtle px-4 py-2.5 text-xs text-accent-text"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Connection recovered. Serving the latest live configuration snapshot for{' '}
                  {environment}.
                </span>
              </div>
            )}

            {playground.source === 'cached' && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-warning-border bg-warning-subtle px-4 py-3 text-xs text-warning-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Fallback active: using cached snapshot</p>
                  <p>
                    {getPlaygroundErrorMessage(playground.error)}{' '}
                    {lastSyncedExact
                      ? `Continuing with the last validated snapshot from ${lastSyncedExact}.`
                      : 'Continuing with the last validated snapshot.'}{' '}
                    {playground.simulatedOutage
                      ? 'Disable outage simulation to recover immediately.'
                      : 'Automatic polling continues to check for recovery.'}
                  </p>
                </div>
              </div>
            )}

            {playground.source === 'defaults' && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-info-border bg-info-subtle px-4 py-3 text-xs text-info-text"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Fallback active: using safe application defaults
                  </p>
                  <p>
                    {getPlaygroundErrorMessage(playground.error)} No validated cached
                    snapshot exists for {environment}, so safe defaults are active.{' '}
                    {playground.simulatedOutage
                      ? 'Disable outage simulation to fetch live configuration.'
                      : 'Automatic polling will recover to LIVE on the next valid response.'}
                  </p>
                </div>
              </div>
            )}

            {isConfigHardError && (
              <ErrorState
                title="Unable to load configuration"
                message={getPlaygroundErrorMessage(playground.error)}
                code={playground.error?.code}
                onRetry={playground.refresh}
                retrying={playground.isFetching}
              />
            )}

            {playground.source === 'loading' && <PlaygroundSkeleton />}

            {(playground.source === 'live' ||
              playground.source === 'cached' ||
              playground.source === 'defaults') && (
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
                <ConsumerCheckoutPreview
                  config={playground.config}
                  source={playground.source}
                />
                <ConfigInspector
                  config={playground.config}
                  environment={environment}
                  source={playground.source}
                  isFallback={playground.isFallback}
                />
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
