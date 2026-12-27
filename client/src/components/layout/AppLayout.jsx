import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Flag,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from './Logo.jsx';
import { Button, ThemeToggle } from '../ui/index.js';
import { useCurrentUser, useLogout } from '../../features/auth/useAuth.js';
import { getAuthErrorMessage } from '../../features/auth/authUtils.js';
import { useProjects } from '../../features/projects/useProjects.js';
import { ProjectSelector } from '../../features/projects/components/ProjectSelector.jsx';
import { ProjectDialog } from '../../features/projects/components/ProjectDialog.jsx';
import { cn } from '../../lib/utils.js';

const UPCOMING_NAV_ITEMS = [
  { key: 'playground', label: 'Consumer Playground', icon: Play },
];

function SidebarContent({
  collapsed = false,
  activeProject,
  projects,
  projectsLoading,
  user,
  loggingOut,
  onLogout,
  onOpenCreateProject,
  onNavigate,
  onCloseMobile,
  onToggleCollapse,
  showCollapseToggle = false,
  showMobileClose = false,
}) {
  const location = useLocation();
  const envParam = new URLSearchParams(location.search).get('environment');
  const envSuffix =
    envParam && ['development', 'staging', 'production'].includes(envParam)
      ? `?environment=${envParam}`
      : '';

  const overviewPath = activeProject
    ? `/projects/${activeProject.id}/overview${envSuffix}`
    : '/dashboard';
  const flagsPath = activeProject
    ? `/projects/${activeProject.id}/flags${envSuffix}`
    : null;
  const configsPath = activeProject
    ? `/projects/${activeProject.id}/configurations${envSuffix}`
    : null;
  const historyPath = activeProject ? `/projects/${activeProject.id}/history` : null;

  return (
    <div className="flex h-full flex-col bg-bg-secondary">
      <div
        className={cn(
          'flex h-14 shrink-0 items-center border-b border-border',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <Link
          to="/dashboard"
          onClick={onNavigate}
          aria-label="ToggleOps home"
          className="inline-flex min-w-0 items-center rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
        >
          <Logo markSize={24} showWordmark={!collapsed} />
        </Link>

        {showMobileClose && (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className={cn('border-b border-border py-3', collapsed ? 'px-2' : 'px-3')}>
        <ProjectSelector
          projects={projects}
          activeProject={activeProject}
          isLoading={projectsLoading}
          collapsed={collapsed}
          onCreateProject={() => {
            onNavigate?.();
            onOpenCreateProject();
          }}
          onSelect={onNavigate}
        />
      </div>

      <nav
        aria-label="Workspace navigation"
        className={cn(
          'flex-1 space-y-1 overflow-y-auto py-3',
          collapsed ? 'px-2' : 'px-3',
        )}
      >
        <NavLink
          to={overviewPath}
          end
          onClick={onNavigate}
          title={collapsed ? 'Overview' : undefined}
          className={({ isActive }) =>
            cn(
              'flex h-9 items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
              collapsed ? 'justify-center px-0' : 'px-2.5',
              isActive
                ? 'bg-accent-subtle text-accent-text'
                : 'text-text-secondary hover:bg-surface-hover hover:text-text',
            )
          }
        >
          <LayoutDashboard className="h-4 w-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span className="truncate">Overview</span>}
        </NavLink>

        {[
          { key: 'flags', label: 'Feature Flags', to: flagsPath, icon: Flag },
          {
            key: 'configs',
            label: 'Configurations',
            to: configsPath,
            icon: SlidersHorizontal,
          },
          {
            key: 'history',
            label: 'Audit History',
            to: historyPath,
            icon: History,
          },
        ].map(({ key, label, to, icon: Icon }) =>
          to ? (
            <NavLink
              key={key}
              to={to}
              onClick={onNavigate}
              title={collapsed ? label : undefined}
              className={({ isActive }) =>
                cn(
                  'flex h-9 items-center gap-2.5 rounded-md text-[13px] font-medium transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring',
                  collapsed ? 'justify-center px-0' : 'px-2.5',
                  isActive
                    ? 'bg-accent-subtle text-accent-text'
                    : 'text-text-secondary hover:bg-surface-hover hover:text-text',
                )
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{label}</span>}
            </NavLink>
          ) : (
            <span
              key={key}
              role="link"
              aria-disabled="true"
              title={collapsed ? `${label} (select a project)` : 'Select a project first'}
              className={cn(
                'flex h-9 cursor-not-allowed items-center gap-2.5 rounded-md text-[13px] text-text-muted opacity-60 select-none',
                collapsed ? 'justify-center px-0' : 'px-2.5',
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!collapsed && <span className="truncate">{label}</span>}
            </span>
          ),
        )}

        <div className="pt-2">
          {!collapsed && (
            <p className="px-2.5 pb-1.5 font-mono text-[10px] font-medium tracking-wider text-text-muted uppercase">
              Coming soon
            </p>
          )}
          <div className="space-y-0.5">
            {UPCOMING_NAV_ITEMS.map(({ key, label, icon: Icon }) => (
              <span
                key={key}
                role="link"
                aria-disabled="true"
                title={
                  collapsed ? `${label} (coming soon)` : `${label} is not yet available`
                }
                className={cn(
                  'flex h-9 cursor-not-allowed items-center rounded-md text-[13px] text-text-muted opacity-70 select-none',
                  collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-2.5',
                )}
              >
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{label}</span>}
                </span>
                {!collapsed && (
                  <span className="shrink-0 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[9px] font-medium tracking-wide text-text-muted uppercase">
                    Soon
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      </nav>

      <div
        className={cn(
          'shrink-0 border-t border-border py-3',
          collapsed ? 'px-2' : 'px-3',
        )}
      >
        {!collapsed && user && (
          <div className="mb-2.5 min-w-0 rounded-md border border-border bg-surface px-2.5 py-2">
            <p className="truncate text-[13px] font-medium text-text">{user.name}</p>
            <p className="truncate font-mono text-[11px] text-text-secondary">
              {user.email}
            </p>
          </div>
        )}

        <div
          className={cn(
            'flex items-center gap-2',
            collapsed ? 'flex-col' : 'justify-between',
          )}
        >
          <Button
            variant="secondary"
            size={collapsed ? 'icon' : 'sm'}
            loading={loggingOut}
            disabled={loggingOut}
            onClick={onLogout}
            aria-label="Sign out"
            title={collapsed ? 'Sign out' : undefined}
            className={collapsed ? 'w-9' : 'flex-1 justify-center'}
          >
            {!loggingOut && <LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
            {!collapsed && <span>Sign out</span>}
          </Button>

          {showCollapseToggle && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-secondary transition-colors hover:border-border-strong hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function AppLayout({
  title,
  activeProjectId,
  activeProject: providedProject,
  headerActions,
  children,
}) {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const logoutMutation = useLogout();
  const projectsQuery = useProjects();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  const projects = projectsQuery.data ?? [];
  const activeProject =
    providedProject ??
    (activeProjectId
      ? (projects.find((project) => project.id === activeProjectId) ?? null)
      : null);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    if (logoutMutation.isPending) return;

    try {
      await logoutMutation.mutateAsync();
      toast.success('Signed out');
      navigate('/login', { replace: true });
    } catch (error) {
      toast.error('Sign out failed', {
        description: getAuthErrorMessage(error, 'login'),
      });
    }
  };

  return (
    <div className="flex min-h-screen bg-bg text-text">
      <aside
        aria-label="Sidebar"
        className={cn(
          'hidden shrink-0 border-r border-border transition-[width] duration-150 lg:sticky lg:top-0 lg:block lg:h-screen',
          sidebarCollapsed ? 'lg:w-16' : 'lg:w-64',
        )}
      >
        <SidebarContent
          collapsed={sidebarCollapsed}
          activeProject={activeProject}
          projects={projects}
          projectsLoading={projectsQuery.isPending}
          user={user}
          loggingOut={logoutMutation.isPending}
          onLogout={handleLogout}
          onOpenCreateProject={() => setCreateDialogOpen(true)}
          onToggleCollapse={() => setSidebarCollapsed((current) => !current)}
          showCollapseToggle
        />
      </aside>

      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation"
        >
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-72 max-w-[85vw] border-r border-border shadow-sm">
            <SidebarContent
              activeProject={activeProject}
              projects={projects}
              projectsLoading={projectsQuery.isPending}
              user={user}
              loggingOut={logoutMutation.isPending}
              onLogout={handleLogout}
              onOpenCreateProject={() => setCreateDialogOpen(true)}
              onNavigate={() => setMobileMenuOpen(false)}
              onCloseMobile={() => setMobileMenuOpen(false)}
              showMobileClose
            />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-bg/95 px-4 backdrop-blur-sm sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="min-w-0 truncate text-sm font-medium text-text">
              {title ?? (activeProject ? activeProject.name : 'Projects')}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {headerActions}
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
          {children}
        </main>
      </div>

      <ProjectDialog
        open={createDialogOpen}
        onClose={() => setCreateDialogOpen(false)}
        mode="create"
        onSuccess={(project) => navigate(`/projects/${project.id}/overview`)}
      />
    </div>
  );
}
