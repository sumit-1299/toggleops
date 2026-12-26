import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';
import { dashboardKeys } from '../dashboard/dashboardKeys.js';
import { settingKeys } from './settingKeys.js';

const USER_A = {
  id: '507f1f77bcf86cd799439011',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-12-25T12:00:00.000Z',
};

const USER_B = {
  id: '507f1f77bcf86cd799439022',
  name: 'Grace Hopper',
  email: 'grace@example.com',
  createdAt: '2026-12-25T12:00:00.000Z',
};

const PROJECT_1 = {
  id: '607f1f77bcf86cd7994390aa',
  name: 'SkillSwap API',
  description: 'Flags for SkillSwap services',
  ownerId: USER_A.id,
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const PROJECT_2 = {
  id: '607f1f77bcf86cd7994390bb',
  name: 'Billing Engine',
  description: 'Billing settings',
  ownerId: USER_A.id,
  createdAt: '2026-12-24T12:00:00.000Z',
  updatedAt: '2026-12-24T12:05:00.000Z',
};

const FLAG_DARK = {
  id: '707f1f77bcf86cd799439001',
  projectId: PROJECT_1.id,
  key: 'dark_mode',
  kind: 'feature_flag',
  type: 'boolean',
  description: 'Enables dark interface theme',
  values: { development: true, staging: true, production: false },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const FLAG_MAINT = {
  id: '707f1f77bcf86cd799439002',
  projectId: PROJECT_1.id,
  key: 'maintenance_mode',
  kind: 'feature_flag',
  type: 'boolean',
  description: 'Shows maintenance banner',
  values: { development: false, staging: false, production: false },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_RETRIES = {
  id: '707f1f77bcf86cd799439003',
  projectId: PROJECT_1.id,
  key: 'max_retries',
  kind: 'configuration',
  type: 'number',
  description: 'Maximum retry attempts',
  values: { development: 0, staging: 2, production: 5 },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_WELCOME = {
  id: '707f1f77bcf86cd799439004',
  projectId: PROJECT_1.id,
  key: 'welcome_message',
  kind: 'configuration',
  type: 'string',
  description: 'Banner copy',
  values: { development: '', staging: 'Hello Staging', production: 'Welcome' },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_BOOL = {
  id: '707f1f77bcf86cd799439005',
  projectId: PROJECT_1.id,
  key: 'show_banner',
  kind: 'configuration',
  type: 'boolean',
  description: 'Toggle promo banner',
  values: { development: false, staging: true, production: false },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emptyDashboard(environment = 'development', projectCount = 1) {
  return {
    environment,
    projectCount,
    counts: {
      featureFlags: { total: 0, enabled: 0, disabled: 0 },
      configurations: { total: 0 },
    },
    recentChanges: [],
  };
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderApp(initialEntries, queryClient = createTestQueryClient()) {
  const router = createMemoryRouter(buildAppRoutes(), { initialEntries });

  const utils = render(
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>,
  );

  return { ...utils, router, queryClient };
}

describe('Feature Flags & Configurations workspace', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('lists feature flags with accessible ON/OFF labels and preserves environment across sidebar nav', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        const parsed = new URL(target);
        if (parsed.searchParams.get('kind') === 'configuration') {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: { settings: [CONFIG_RETRIES, CONFIG_WELCOME, CONFIG_BOOL] },
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [FLAG_DARK, FLAG_MAINT] } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags?environment=staging`]);

    expect(
      await screen.findByRole('heading', { name: 'Feature Flags' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('2 flags')).toBeInTheDocument();
    expect(
      screen.getAllByRole('switch', { name: 'Toggle dark_mode in staging (ON)' }).length,
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.getAllByRole('switch', { name: 'Toggle maintenance_mode in staging (OFF)' })
        .length,
    ).toBeGreaterThanOrEqual(1);

    const sidebar = screen.getByRole('navigation', { name: 'Workspace navigation' });
    await user.click(within(sidebar).getByRole('link', { name: 'Configurations' }));

    expect(
      await screen.findByRole('heading', { name: 'Configurations' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(
      `/projects/${PROJECT_1.id}/configurations`,
    );
    expect(router.state.location.search).toBe('?environment=staging');
    expect(await screen.findByText('3 settings')).toBeInTheDocument();
    expect(screen.getAllByText('0').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('empty string').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('false').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('number').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('string').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('boolean').length).toBeGreaterThanOrEqual(1);
  });

  it('filters feature flags by state and environment and persists in URL', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        const parsed = new URL(target);
        if (parsed.searchParams.get('state') === 'enabled') {
          return Promise.resolve(
            jsonResponse({ success: true, data: { settings: [FLAG_DARK] } }),
          );
        }
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [FLAG_DARK, FLAG_MAINT] } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`]);
    await screen.findByText('2 flags');

    await user.click(screen.getByRole('tab', { name: 'Staging' }));
    await user.click(screen.getByRole('button', { name: 'Enabled' }));

    expect(await screen.findByText('1 flag matching')).toBeInTheDocument();
    expect(router.state.location.search).toContain('environment=staging');
    expect(router.state.location.search).toContain('state=enabled');

    expect(
      fetchSpy.mock.calls.some(([url]) => {
        const s = String(url);
        return (
          s.includes('/settings') &&
          s.includes('environment=staging') &&
          s.includes('state=enabled')
        );
      }),
    ).toBe(true);

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(await screen.findByText('2 flags')).toBeInTheDocument();
    expect(router.state.location.search).not.toContain('state=');
  });

  it('debounces search input by 300ms and distinguishes empty project from empty search', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        const parsed = new URL(target);
        if (parsed.searchParams.get('search') === 'missing') {
          return Promise.resolve(jsonResponse({ success: true, data: { settings: [] } }));
        }
        return Promise.resolve(jsonResponse({ success: true, data: { settings: [] } }));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`]);
    expect(await screen.findByText('No feature flags yet')).toBeInTheDocument();

    vi.useFakeTimers();
    const searchInput = screen.getByRole('searchbox', {
      name: 'Search feature flags by key',
    });
    fireEvent.change(searchInput, { target: { value: 'missing' } });

    expect(router.state.location.search).not.toContain('search=missing');

    act(() => {
      vi.advanceTimersByTime(310);
    });
    vi.useRealTimers();

    expect(await screen.findByText('No matching feature flags')).toBeInTheDocument();
    expect(router.state.location.search).toContain('search=missing');
  });

  it('supports WAI-ARIA arrow, Home, and End keyboard navigation on EnvironmentSelector', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [FLAG_DARK] } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`]);
    await screen.findByText('1 flag');

    const devTab = screen.getByRole('tab', { name: 'Development' });
    const stagingTab = screen.getByRole('tab', { name: 'Staging' });
    const prodTab = screen.getByRole('tab', { name: 'Production' });

    devTab.focus();
    await user.keyboard('{ArrowRight}');
    expect(stagingTab).toHaveFocus();
    expect(stagingTab).toHaveAttribute('aria-selected', 'true');
    expect(router.state.location.search).toContain('environment=staging');

    await user.keyboard('{End}');
    expect(prodTab).toHaveFocus();
    expect(prodTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{Home}');
    expect(devTab).toHaveFocus();
    expect(devTab).toHaveAttribute('aria-selected', 'true');

    await user.keyboard('{ArrowLeft}');
    expect(prodTab).toHaveFocus();
    expect(prodTab).toHaveAttribute('aria-selected', 'true');
  });

  it('recovers from network failure and clears cache on 401 expiry', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      settingKeys.list(USER_A.id, PROJECT_1.id, {
        kind: 'feature_flag',
        search: '',
        environment: null,
        state: null,
      }),
      [FLAG_DARK],
      { updatedAt: Date.now() - 60_000 },
    );

    let attempt = 0;
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        attempt += 1;
        if (attempt === 1) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
            },
            401,
          ),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`], queryClient);
    expect(await screen.findByText('Unable to load feature flags')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('isolates cached settings across users and avoids stale flags on rapid project switching', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      settingKeys.list(USER_A.id, PROJECT_1.id, {
        kind: 'feature_flag',
        search: '',
        environment: null,
        state: null,
      }),
      [FLAG_DARK],
    );

    let resolveProject2;
    const project2Promise = new Promise((resolve) => {
      resolveProject2 = resolve;
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_B } }));
      }
      if (target.includes(`/projects/${PROJECT_2.id}/settings`)) {
        return project2Promise;
      }
      if (target.endsWith(`/projects/${PROJECT_2.id}`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { project: { ...PROJECT_2, ownerId: USER_B.id } },
          }),
        );
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    renderApp([`/projects/${PROJECT_2.id}/flags`], queryClient);

    expect(await screen.findByLabelText('Loading feature flags')).toBeInTheDocument();
    expect(screen.queryAllByText('dark_mode')).toHaveLength(0);

    resolveProject2(jsonResponse({ success: true, data: { settings: [] } }));
    expect(await screen.findByText('No feature flags yet')).toBeInTheDocument();
  });

  it('invalidates cached dashboard projectCount after creating a project', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const dashboardKey = dashboardKeys.detail(USER_A.id, PROJECT_1.id, 'development');
    queryClient.setQueryData(dashboardKey, emptyDashboard('development', 1));

    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'POST' && target.endsWith('/projects')) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_2 } }, 201),
        );
      }
      if (target.includes(`/projects/${PROJECT_2.id}/dashboard`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: emptyDashboard('development', 2) }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_2.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_2 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    renderApp(['/dashboard'], queryClient);
    await screen.findByText('SkillSwap API');

    await user.click(screen.getByRole('button', { name: /New project/i }));
    const dialog = screen.getByRole('dialog', { name: 'Create project' });
    await user.type(within(dialog).getByLabelText(/Project name/i), 'Billing Engine');
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }));

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: dashboardKeys.user(USER_A.id),
      });
    });
    expect(await screen.findByText('2 projects in workspace')).toBeInTheDocument();
  });
});
