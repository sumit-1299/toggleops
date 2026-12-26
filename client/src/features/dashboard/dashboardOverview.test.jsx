import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';
import { dashboardKeys } from './dashboardKeys.js';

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

function makeDashboard(environment, overrides = {}) {
  return {
    environment,
    projectCount: 3,
    counts: {
      featureFlags: { total: 4, enabled: 3, disabled: 1 },
      configurations: { total: 2 },
    },
    recentChanges: [
      {
        id: '807f1f77bcf86cd799439001',
        projectId: PROJECT_1.id,
        actor: {
          id: USER_A.id,
          name: 'Ada Lovelace',
          email: 'ada@example.com',
        },
        key: 'dark_mode',
        action: 'updated',
        environments: ['staging'],
        before: {
          key: 'dark_mode',
          kind: 'feature_flag',
          type: 'boolean',
          description: 'Enable dark mode',
          values: { development: false, staging: false, production: false },
        },
        after: {
          key: 'dark_mode',
          kind: 'feature_flag',
          type: 'boolean',
          description: 'Enable dark mode',
          values: { development: false, staging: true, production: false },
        },
        createdAt: '2026-12-26T05:00:00.000Z',
      },
      {
        id: '807f1f77bcf86cd799439002',
        projectId: PROJECT_1.id,
        actor: null,
        key: 'welcome_message',
        action: 'deleted',
        environments: ['development', 'staging', 'production'],
        before: {
          key: 'welcome_message',
          kind: 'configuration',
          type: 'string',
          description: '',
          values: { development: '', staging: 'Hi', production: 'Welcome' },
        },
        after: null,
        createdAt: '2026-12-26T04:00:00.000Z',
      },
      {
        id: '807f1f77bcf86cd799439003',
        projectId: PROJECT_1.id,
        actor: {
          id: USER_A.id,
          name: 'Ada Lovelace',
          email: 'ada@example.com',
        },
        key: 'max_retries',
        action: 'updated',
        environments: [],
        before: {
          key: 'max_retries',
          kind: 'configuration',
          type: 'number',
          description: '',
          values: { development: 0, staging: 0, production: 0 },
        },
        after: {
          key: 'max_retries',
          kind: 'configuration',
          type: 'number',
          description: 'Retry budget',
          values: { development: 0, staging: 0, production: 0 },
        },
        createdAt: '2026-12-26T03:00:00.000Z',
      },
    ],
    ...overrides,
  };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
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

describe('Project overview dashboard', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('defaults to development, renders real counts, distribution bar, and project-wide activity', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment');
        return Promise.resolve(jsonResponse({ success: true, data: makeDashboard(env) }));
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

    renderApp([`/projects/${PROJECT_1.id}/overview`]);

    expect(
      await screen.findByRole('heading', { name: 'SkillSwap API' }),
    ).toBeInTheDocument();

    const stats = await screen.findByLabelText('Environment statistics');
    expect(within(stats).getByText('Total feature flags')).toBeInTheDocument();
    expect(within(stats).getByText('4')).toBeInTheDocument();
    expect(within(stats).getByText('3')).toBeInTheDocument();
    expect(within(stats).getByText('1')).toBeInTheDocument();
    expect(within(stats).getByText('2')).toBeInTheDocument();

    expect(screen.getByText('3 projects in workspace')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Feature flag distribution: 3 enabled and 1 disabled out of 4 total',
      }),
    ).toBeInTheDocument();

    // Recent activity: missing actor fallback, deleted setting, falsy values, description-only update
    const activityList = screen.getByRole('list', { name: 'Recent project activity' });
    expect(within(activityList).getByText('dark_mode')).toBeInTheDocument();
    expect(within(activityList).getByText('false')).toBeInTheDocument();
    expect(within(activityList).getByText('true')).toBeInTheDocument();
    expect(within(activityList).getByText('welcome_message')).toBeInTheDocument();
    expect(within(activityList).getByText('Deleted user')).toBeInTheDocument();
    expect(within(activityList).getByText('""')).toBeInTheDocument();
    expect(within(activityList).getByText('max_retries')).toBeInTheDocument();
    expect(within(activityList).getByText('Description')).toBeInTheDocument();
    expect(within(activityList).getByText('(empty)')).toBeInTheDocument();
    expect(within(activityList).getByText('"Retry budget"')).toBeInTheDocument();

    const dashboardCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/dashboard'),
    );
    expect(String(dashboardCall[0])).toContain('environment=development');
  });

  it('switches environments, updates URL query parameter, and falls back for invalid param', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment');
        const counts =
          env === 'staging'
            ? {
                featureFlags: { total: 4, enabled: 1, disabled: 3 },
                configurations: { total: 2 },
              }
            : {
                featureFlags: { total: 4, enabled: 0, disabled: 4 },
                configurations: { total: 2 },
              };
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: makeDashboard(env, { counts, recentChanges: [] }),
          }),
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

    const { router } = renderApp([
      `/projects/${PROJECT_1.id}/overview?environment=invalid`,
    ]);

    expect(
      await screen.findByRole('img', {
        name: 'Feature flag distribution: 0 enabled and 4 disabled out of 4 total',
      }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Staging' }));

    expect(
      await screen.findByRole('img', {
        name: 'Feature flag distribution: 1 enabled and 3 disabled out of 4 total',
      }),
    ).toBeInTheDocument();
    expect(router.state.location.search).toBe('?environment=staging');
  });

  it('renders empty dashboard with zero counts and no recent activity', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: makeDashboard('development', {
              projectCount: 1,
              counts: {
                featureFlags: { total: 0, enabled: 0, disabled: 0 },
                configurations: { total: 0 },
              },
              recentChanges: [],
            }),
          }),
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

    renderApp([`/projects/${PROJECT_1.id}/overview`]);

    expect(await screen.findByText('No recent activity')).toBeInTheDocument();
    expect(screen.getByText('1 project in workspace')).toBeInTheDocument();
    expect(
      screen.getByRole('img', {
        name: 'Feature flag distribution: no feature flags created yet',
      }),
    ).toBeInTheDocument();
  });

  it('isolates dashboard cache across users and projects', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      dashboardKeys.detail(USER_A.id, PROJECT_2.id, 'development'),
      makeDashboard('development', {
        counts: {
          featureFlags: { total: 9, enabled: 9, disabled: 0 },
          configurations: { total: 9 },
        },
      }),
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_B } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: makeDashboard('development', {
              projectCount: 1,
              counts: {
                featureFlags: { total: 0, enabled: 0, disabled: 0 },
                configurations: { total: 0 },
              },
              recentChanges: [],
            }),
          }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { project: { ...PROJECT_1, ownerId: USER_B.id } },
          }),
        );
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    renderApp([`/projects/${PROJECT_1.id}/overview`], queryClient);

    expect(await screen.findByText('No recent activity')).toBeInTheDocument();
    expect(screen.queryByText('9')).not.toBeInTheDocument();
  });

  it('retries dashboard after network failure and supports manual refresh', async () => {
    const user = userEvent.setup();
    let dashboardCalls = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        dashboardCalls += 1;
        if (dashboardCalls === 1) {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: makeDashboard('development', {
              counts: {
                featureFlags: {
                  total: dashboardCalls === 2 ? 2 : 5,
                  enabled: 1,
                  disabled: dashboardCalls === 2 ? 1 : 4,
                },
                configurations: { total: 0 },
              },
              recentChanges: [],
            }),
          }),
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

    renderApp([`/projects/${PROJECT_1.id}/overview`]);

    expect(await screen.findByText('Unable to load dashboard')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    const stats = await screen.findByLabelText('Environment statistics');
    expect(within(stats).getByText('2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Refresh overview' }));
    await waitFor(() => {
      expect(within(stats).getByText('5')).toBeInTheDocument();
    });
  });

  it('shows INVALID_RESPONSE error state on malformed dashboard payload', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        return Promise.resolve(jsonResponse({ success: true, data: {} }, 200));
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

    renderApp([`/projects/${PROJECT_1.id}/overview`]);

    expect(await screen.findByText('Unable to load dashboard')).toBeInTheDocument();
    expect(screen.getByText('INVALID_RESPONSE')).toBeInTheDocument();
  });

  it('clears cache and redirects to /login when dashboard returns 401', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      dashboardKeys.detail(USER_A.id, PROJECT_1.id, 'development'),
      makeDashboard('development'),
      { updatedAt: Date.now() - 60_000 },
    );

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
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

    const { router } = renderApp([`/projects/${PROJECT_1.id}/overview`], queryClient);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(
      queryClient.getQueryData(
        dashboardKeys.detail(USER_A.id, PROJECT_1.id, 'development'),
      ),
    ).toBeUndefined();
  });

  it('shows Project not found when dashboard returns 404', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: { code: 'PROJECT_NOT_FOUND', message: 'Project not found' },
            },
            404,
          ),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: { code: 'PROJECT_NOT_FOUND', message: 'Project not found' },
            },
            404,
          ),
        );
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    renderApp([`/projects/${PROJECT_1.id}/overview`]);

    expect(await screen.findByText('Project not found')).toBeInTheDocument();
    expect(screen.getByText('PROJECT_NOT_FOUND')).toBeInTheDocument();
  });
});
