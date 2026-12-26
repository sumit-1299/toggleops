import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, History, RotateCw } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  Skeleton,
} from '../components/ui/index.js';
import { useProject } from '../features/projects/useProjects.js';
import { getProjectErrorMessage } from '../features/projects/projectUtils.js';
import { useProjectHistory } from '../features/history/useHistory.js';
import {
  getHistoryErrorMessage,
  resolveLimitParam,
  resolvePageParam,
} from '../features/history/historyUtils.js';
import { HistoryEventRow } from '../features/history/components/HistoryEventRow.jsx';
import { HistoryPagination } from '../features/history/components/HistoryPagination.jsx';
import { cn } from '../lib/utils.js';

function HistorySkeleton() {
  return (
    <Card aria-label="Loading audit history">
      <div className="divide-y divide-border">
        {[0, 1, 2, 3, 4].map((index) => (
          <div
            key={index}
            className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Skeleton className="h-5 w-16" />
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-5 w-14" />
            </div>
            <Skeleton className="h-3.5 w-36" />
          </div>
        ))}
      </div>
    </Card>
  );
}

export function HistoryPage() {
  const { projectId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const limit = resolveLimitParam(searchParams.get('limit'));
  const page = resolvePageParam(searchParams.get('page'), limit);

  const projectQuery = useProject(projectId);
  const historyQuery = useProjectHistory(projectId, { page, limit });

  const project = projectQuery.data ?? null;
  const historyData = historyQuery.data ?? null;
  const events = historyData?.events ?? [];
  const pagination = historyData?.pagination ?? null;

  const isProjectNotFound =
    projectQuery.isInvalidId ||
    projectQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    projectQuery.error?.status === 404 ||
    historyQuery.error?.code === 'PROJECT_NOT_FOUND' ||
    historyQuery.error?.status === 404;

  const isRefreshing = historyQuery.isFetching || projectQuery.isFetching;
  const isOutOfRange =
    pagination !== null &&
    events.length === 0 &&
    pagination.total > 0 &&
    pagination.page > pagination.totalPages;

  const handlePageChange = (nextPage) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', String(nextPage));
    nextParams.set('limit', String(limit));
    setSearchParams(nextParams);
  };

  const handleLimitChange = (nextLimit) => {
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set('page', '1');
    nextParams.set('limit', String(nextLimit));
    setSearchParams(nextParams);
  };

  const handleRefresh = () => {
    if (isRefreshing || isProjectNotFound) return;
    projectQuery.refetch();
    historyQuery.refetch();
  };

  const headerActions =
    project && !isProjectNotFound ? (
      <Button
        size="sm"
        variant="secondary"
        disabled={isRefreshing}
        onClick={handleRefresh}
        aria-label="Refresh audit history"
      >
        <RotateCw
          className={cn('h-3.5 w-3.5', isRefreshing && 'animate-spin')}
          aria-hidden="true"
        />
        <span className="hidden sm:inline">
          {isRefreshing ? 'Refreshing…' : 'Refresh'}
        </span>
      </Button>
    ) : null;

  return (
    <AppLayout
      activeProjectId={projectId}
      activeProject={project}
      title="Audit History"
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

          <Badge variant="neutral" className="font-mono text-[10px] uppercase">
            Project-wide
          </Badge>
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
                  Audit History
                </h1>
                {pagination && (
                  <span className="font-mono text-xs text-text-secondary tabular-nums">
                    {pagination.total} {pagination.total === 1 ? 'event' : 'events'}
                  </span>
                )}
              </div>
              <p className="text-sm text-text-secondary">
                {project
                  ? `Chronological record of all committed flag and configuration changes across every environment in ${project.name}.`
                  : 'Chronological record of all committed changes across every environment in this project.'}
              </p>
            </div>

            {historyQuery.isPending && <HistorySkeleton />}

            {historyQuery.isError && !isProjectNotFound && (
              <ErrorState
                title="Unable to load audit history"
                message={getHistoryErrorMessage(historyQuery.error)}
                code={historyQuery.error?.code}
                onRetry={() => historyQuery.refetch()}
                retrying={historyQuery.isFetching}
              />
            )}

            {historyQuery.isSuccess && pagination && pagination.total === 0 && (
              <EmptyState
                icon={History}
                title="No audit history yet"
                description="Committed changes to feature flags and configurations in this project will be recorded here, newest first."
              />
            )}

            {historyQuery.isSuccess && isOutOfRange && (
              <EmptyState
                icon={History}
                title="Page out of range"
                description={`Page ${pagination.page} has no events. This project has ${pagination.total} total ${pagination.total === 1 ? 'event' : 'events'} across ${pagination.totalPages} ${pagination.totalPages === 1 ? 'page' : 'pages'}.`}
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handlePageChange(1)}
                    >
                      Go to page 1
                    </Button>
                    {pagination.totalPages > 1 && (
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => handlePageChange(pagination.totalPages)}
                      >
                        Go to page {pagination.totalPages}
                      </Button>
                    )}
                  </div>
                }
              />
            )}

            {historyQuery.isSuccess && events.length > 0 && (
              <div className="space-y-4">
                <Card className="overflow-hidden">
                  <ul
                    className="divide-y divide-border"
                    aria-label="Audit history events"
                  >
                    {events.map((event) => (
                      <HistoryEventRow key={event.id} event={event} />
                    ))}
                  </ul>
                </Card>

                {pagination && (
                  <HistoryPagination
                    pagination={pagination}
                    isFetching={historyQuery.isFetching}
                    onPageChange={handlePageChange}
                    onLimitChange={handleLimitChange}
                  />
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
