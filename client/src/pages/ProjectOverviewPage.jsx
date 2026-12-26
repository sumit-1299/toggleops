import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Flag,
  FolderKanban,
  Pencil,
  Power,
  PowerOff,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import { toast } from 'sonner';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EnvironmentBadge,
  ErrorState,
  Skeleton,
} from '../components/ui/index.js';
import { useProject } from '../features/projects/useProjects.js';
import {
  formatProjectTimestamp,
  getProjectErrorMessage,
} from '../features/projects/projectUtils.js';
import { ProjectDialog } from '../features/projects/components/ProjectDialog.jsx';
import { useProjectDashboard } from '../features/dashboard/useDashboard.js';
import {
  getDashboardErrorMessage,
  resolveEnvironmentParam,
} from '../features/dashboard/dashboardUtils.js';
import { EnvironmentSelector } from '../features/dashboard/components/EnvironmentSelector.jsx';
import { DistributionBar } from '../features/dashboard/components/DistributionBar.jsx';
import { RecentActivityList } from '../features/dashboard/components/RecentActivityList.jsx';
import { cn } from '../lib/utils.js';

function MetricCard({ label, value, icon: Icon, iconClassName, valueClassName }) {
  return (
    <Card>
      <CardContent className="flex items-start justify-between gap-3 p-4 sm:p-5">
        <div className="min-w-0 space-y-1.5">
          <p className="text-xs font-medium text-text-secondary">{label}</p>
          <p
            className={cn(
              'font-mono text-2xl font-semibold tracking-tight tabular-nums text-text',
              valueClassName,
            )}
          >
            {value}
          </p>
        </div>
        <div
          className={cn(
            'flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-bg-secondary',
            iconClassName,
          )}
          aria-hidden="true"
        >
          <Icon className="h-4 w-4" />
        </div>
      </CardContent>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-label="Loading dashboard statistics" className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((index) => (
          <Card key={index}>
            <CardContent className="flex items-start justify-between p-5">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-7 w-12" />
              </div>
              <Skeleton className="h-8 w-8 rounded-md" />
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardContent className="space-y-3 p-5">
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-28" />
            <Skeleton className="h-3.5 w-36" />
          </div>
          <Skeleton className="h-2.5 w-full rounded-full" />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-3.5 w-52" />
        </CardHeader>
        <div className="divide-y divide-border border-t border-border">
          {[0, 1, 2].map((index) => (
            <div key={index} className="space-y-2 px-5 py-3.5">
              <div className="flex justify-between gap-4">
                <Skeleton className="h-4 w-44" />
                <Skeleton className="h-3.5 w-28" />
              </div>
              <Skeleton className="h-3.5 w-60 max-w-full" />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

function OverviewHeaderSkeleton() {
  return (
    <div
      aria-label="Loading project details"
      className="space-y-3 border-b border-border pb-5"
    >
      <Skeleton className="h-7 w-56" />
      <Skeleton className="h-4 w-80 max-w-full" />
    </div>
  );
}

export function ProjectOverviewPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [editOpen, setEditOpen] = useState(false);
  const [copiedProjectId, setCopiedProjectId] = useState(null);
  const copyTimerRef = useRef(null);

  const environment = resolveEnvironmentParam(searchParams.get('environment'));

  const projectQuery = useProject(projectId);
  const dashboardQuery = useProjectDashboard(projectId, environment);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const project = projectQuery.data ?? null;
  const dashboard = dashboardQuery.data ?? null;
  const copiedId = Boolean(project?.id) && copiedProjectId === project.id;

  const isProjectNotFound =
    projectQuery.isInvalidId ||
    projectQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    projectQuery.error?.status === 404 ||
    dashboardQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    dashboardQuery.error?.status === 404;

  const isRefreshing = dashboardQuery.isFetching || projectQuery.isFetching;

  const handleEnvironmentChange = (nextEnv) => {
    if (nextEnv === environment && searchParams.get('environment') === nextEnv) {
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('environment', nextEnv);
    setSearchParams(nextParams);
  };

  const handleRefresh = () => {
    if (isRefreshing || isProjectNotFound) return;
    projectQuery.refetch();
    dashboardQuery.refetch();
  };

  const handleCopyProjectId = async () => {
    if (!project?.id) return;

    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(project.id);
      setCopiedProjectId(project.id);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopiedProjectId(null);
      }, 2000);
    } catch {
      toast.error('Unable to copy project ID');
    }
  };

  const headerActions =
    project && !isProjectNotFound ? (
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="secondary"
          disabled={isRefreshing}
          onClick={handleRefresh}
          aria-label="Refresh overview"
        >
          <RotateCw
            className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')}
            aria-hidden="true"
          />
          <span className="hidden sm:inline">
            {isRefreshing ? 'Refreshing…' : 'Refresh'}
          </span>
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setEditOpen(true)}>
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Edit project</span>
          <span className="sm:hidden">Edit</span>
        </Button>
      </div>
    ) : null;

  return (
    <AppLayout
      activeProjectId={projectId}
      activeProject={project}
      title={project?.name ?? (isProjectNotFound ? 'Project unavailable' : 'Overview')}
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

          {dashboard && !isProjectNotFound && (
            <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-text-secondary">
              <FolderKanban className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
              <span>
                {dashboard.projectCount}{' '}
                {dashboard.projectCount === 1 ? 'project' : 'projects'} in workspace
              </span>
            </div>
          )}
        </div>

        {projectQuery.isPending && !projectQuery.isInvalidId && (
          <OverviewHeaderSkeleton />
        )}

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

        {project && !isProjectNotFound && (
          <>
            <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 lg:flex-row lg:items-end">
              <div className="min-w-0 space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="truncate text-2xl font-semibold tracking-tight text-text">
                    {project.name}
                  </h1>
                  <EnvironmentBadge environment={environment} />
                </div>
                <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
                  {project.description || 'No description provided.'}
                </p>
              </div>

              <div className="shrink-0">
                <EnvironmentSelector
                  value={environment}
                  onChange={handleEnvironmentChange}
                />
              </div>
            </div>

            {dashboardQuery.isPending && <DashboardSkeleton />}

            {dashboardQuery.isError && !isProjectNotFound && (
              <ErrorState
                title="Unable to load dashboard"
                message={getDashboardErrorMessage(dashboardQuery.error)}
                code={dashboardQuery.error?.code}
                onRetry={() => dashboardQuery.refetch()}
                retrying={dashboardQuery.isFetching}
              />
            )}

            {dashboard && (
              <div className="space-y-5">
                <div
                  className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
                  aria-label="Environment statistics"
                >
                  <MetricCard
                    label="Total feature flags"
                    value={dashboard.counts.featureFlags.total}
                    icon={Flag}
                    iconClassName="text-text-secondary"
                  />
                  <MetricCard
                    label="Enabled flags"
                    value={dashboard.counts.featureFlags.enabled}
                    icon={Power}
                    iconClassName="border-accent/25 bg-accent-subtle text-accent-text"
                    valueClassName="text-accent-text"
                  />
                  <MetricCard
                    label="Disabled flags"
                    value={dashboard.counts.featureFlags.disabled}
                    icon={PowerOff}
                    iconClassName="text-text-secondary"
                  />
                  <MetricCard
                    label="Configuration settings"
                    value={dashboard.counts.configurations.total}
                    icon={SlidersHorizontal}
                    iconClassName="border-info-border bg-info-subtle text-info-text"
                  />
                </div>

                <Card>
                  <CardContent className="p-4 sm:p-5">
                    <DistributionBar
                      enabled={dashboard.counts.featureFlags.enabled}
                      disabled={dashboard.counts.featureFlags.disabled}
                      total={dashboard.counts.featureFlags.total}
                    />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader className="flex-row flex-wrap items-start justify-between gap-2 pb-4">
                    <div className="space-y-1">
                      <CardTitle>Recent activity</CardTitle>
                      <CardDescription>
                        Latest committed changes across this project.
                      </CardDescription>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Badge
                        variant="neutral"
                        className="font-mono text-[10px] uppercase"
                      >
                        Project-wide
                      </Badge>
                      <Link
                        to={`/projects/${project.id}/history`}
                        className="inline-flex items-center gap-1 rounded-sm text-xs font-medium text-accent-text transition-colors hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                      >
                        View all activity
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </CardHeader>
                  <div className="border-t border-border">
                    <RecentActivityList events={dashboard.recentChanges} />
                  </div>
                </Card>
              </div>
            )}

            <Card className="bg-bg-secondary/50">
              <CardContent className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-text-secondary">Project ID</p>
                  <div className="flex items-center gap-1.5">
                    <code className="truncate font-mono text-[12px] text-text">
                      {project.id}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyProjectId}
                      aria-label={copiedId ? 'Project ID copied' : 'Copy project ID'}
                      title={copiedId ? 'Copied' : 'Copy project ID'}
                      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border border-border bg-surface text-text-secondary transition-colors hover:border-border-strong hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                      {copiedId ? (
                        <Check className="h-3 w-3 text-accent-text" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3 w-3" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-text-secondary">Created</p>
                  <p className="truncate font-mono text-[12px] text-text">
                    {formatProjectTimestamp(project.createdAt)}
                  </p>
                </div>

                <div className="min-w-0 space-y-1">
                  <p className="text-xs text-text-secondary">Last metadata update</p>
                  <p className="truncate font-mono text-[12px] text-text">
                    {formatProjectTimestamp(project.updatedAt)}
                  </p>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>

      <ProjectDialog
        open={editOpen}
        onClose={() => setEditOpen(false)}
        mode="edit"
        project={project}
      />
    </AppLayout>
  );
}
