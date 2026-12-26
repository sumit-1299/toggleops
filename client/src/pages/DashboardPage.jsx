import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, FolderKanban, Pencil, Plus } from 'lucide-react';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import {
  Button,
  Card,
  CardContent,
  CardFooter,
  ErrorState,
  Skeleton,
} from '../components/ui/index.js';
import { useCurrentUser } from '../features/auth/useAuth.js';
import { useProjects } from '../features/projects/useProjects.js';
import {
  formatProjectTimestamp,
  getProjectErrorMessage,
} from '../features/projects/projectUtils.js';
import { ProjectDialog } from '../features/projects/components/ProjectDialog.jsx';
import { ProjectsEmptyState } from '../features/projects/components/ProjectsEmptyState.jsx';

function ProjectsSkeletonGrid() {
  return (
    <div
      aria-label="Loading projects"
      className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
    >
      {[0, 1, 2].map((index) => (
        <Card key={index}>
          <CardContent className="space-y-3 p-5">
            <div className="flex items-center gap-2.5">
              <Skeleton className="h-8 w-8 rounded-md" />
              <Skeleton className="h-4 w-36" />
            </div>
            <Skeleton className="h-3.5 w-full" />
            <Skeleton className="h-3.5 w-2/3" />
          </CardContent>
          <CardFooter className="justify-between py-3">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-7 w-16" />
          </CardFooter>
        </Card>
      ))}
    </div>
  );
}

export function DashboardPage() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const projectsQuery = useProjects();
  const [createOpen, setCreateOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);

  const projects = projectsQuery.data ?? [];

  const headerActions =
    projects.length > 0 ? (
      <Button size="sm" variant="primary" onClick={() => setCreateOpen(true)}>
        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">New project</span>
        <span className="sm:hidden">New</span>
      </Button>
    ) : null;

  return (
    <AppLayout title="Projects" headerActions={headerActions}>
      <div className="space-y-6">
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-5 sm:flex-row sm:items-end">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-text">
              Welcome{user?.name ? `, ${user.name}` : ''}
            </h1>
            <p className="text-sm text-text-secondary">
              Select a project workspace or create a new one to manage environments.
            </p>
          </div>
          {!projectsQuery.isPending && !projectsQuery.isError && projects.length > 0 && (
            <p className="font-mono text-xs text-text-secondary">
              {projects.length} {projects.length === 1 ? 'project' : 'projects'}
            </p>
          )}
        </div>

        {projectsQuery.isPending && <ProjectsSkeletonGrid />}

        {projectsQuery.isError && (
          <ErrorState
            title="Unable to load projects"
            message={getProjectErrorMessage(projectsQuery.error, 'load')}
            code={projectsQuery.error?.code}
            onRetry={() => projectsQuery.refetch()}
            retrying={projectsQuery.isFetching}
          />
        )}

        {projectsQuery.isSuccess && projects.length === 0 && (
          <ProjectsEmptyState onCreateProject={() => setCreateOpen(true)} />
        )}

        {projectsQuery.isSuccess && projects.length > 0 && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {projects.map((project) => (
              <Card
                key={project.id}
                className="flex flex-col justify-between transition-colors hover:border-border-strong"
              >
                <CardContent className="space-y-3 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-bg-secondary text-accent-text">
                        <FolderKanban className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <h2 className="truncate text-[15px] font-semibold tracking-tight text-text">
                        <Link
                          to={`/projects/${project.id}/overview`}
                          className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                        >
                          {project.name}
                        </Link>
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingProject(project)}
                      aria-label={`Edit ${project.name}`}
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <p className="line-clamp-2 min-h-[2.5rem] text-sm leading-relaxed text-text-secondary">
                    {project.description || 'No description provided.'}
                  </p>
                </CardContent>

                <CardFooter className="justify-between gap-2 px-5 py-3">
                  <span className="truncate font-mono text-[11px] text-text-muted">
                    Updated {formatProjectTimestamp(project.updatedAt)}
                  </span>
                  <Link
                    to={`/projects/${project.id}/overview`}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-accent-text transition-colors hover:bg-accent-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
                  >
                    Open
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </div>

      <ProjectDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        mode="create"
        onSuccess={(created) => navigate(`/projects/${created.id}/overview`)}
      />

      <ProjectDialog
        open={Boolean(editingProject)}
        onClose={() => setEditingProject(null)}
        mode="edit"
        project={editingProject}
      />
    </AppLayout>
  );
}
