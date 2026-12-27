import { act, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';
import { authKeys } from '../auth/authKeys.js';
import {
  useCreateConfiguration,
  useCreateFeatureFlag,
  useDeleteSetting,
  useUpdateConfigurationValue,
  useUpdateSettingDescription,
} from '../settings/useSettings.js';
import { historyKeys } from './historyKeys.js';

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
  description: 'Flags for SkillSwap',
  ownerId: USER_A.id,
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const EVENT_CREATED = {
  id: '807f1f77bcf86cd799439001',
  projectId: PROJECT_1.id,
  actor: { id: USER_A.id, name: 'Ada Lovelace', email: 'ada@example.com' },
  key: 'max_retries',
  action: 'created',
  environments: ['development', 'staging', 'production'],
  before: null,
  after: {
    key: 'max_retries',
    kind: 'configuration',
    type: 'number',
    description: 'Retry budget',
    values: { development: 0, staging: 2, production: 5 },
  },
  createdAt: '2026-12-26T10:00:00.000Z',
};

const EVENT_UPDATED_DESC = {
  id: '807f1f77bcf86cd799439002',
  projectId: PROJECT_1.id,
  actor: { id: USER_A.id, name: 'Ada Lovelace', email: 'ada@example.com' },
  key: 'dark_mode',
  action: 'updated',
  environments: [],
  before: {
    key: 'dark_mode',
    kind: 'feature_flag',
    type: 'boolean',
    description: '',
    values: { development: false, staging: true, production: false },
  },
  after: {
    key: 'dark_mode',
    kind: 'feature_flag',
    type: 'boolean',
    description: 'Theme toggle',
    values: { development: false, staging: true, production: false },
  },
  createdAt: '2026-12-26T09:00:00.000Z',
};

const EVENT_DELETED = {
  id: '807f1f77bcf86cd799439003',
  projectId: PROJECT_1.id,
  actor: null,
  key: 'welcome_message',
  action: 'deleted',
  environments: ['development', 'staging', 'production'],
  before: {
    key: 'welcome_message',
    kind: 'configuration',
    type: 'string',
    description: 'Banner copy',
    values: { development: '', staging: 'Hi', production: 'Welcome' },
  },
  after: null,
  createdAt: '2026-12-26T08:00:00.000Z',
};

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

describe('Audit History page and integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders created, description-only updated, and deleted events with expandable details and falsy values', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/history`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              events: [EVENT_CREATED, EVENT_UPDATED_DESC, EVENT_DELETED],
              pagination: { total: 3, page: 1, limit: 20, totalPages: 1 },
            },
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

    renderApp([`/projects/${PROJECT_1.id}/history`]);

    expect(
      await screen.findByRole('heading', { name: 'Audit History' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('3 events')).toBeInTheDocument();
    expect(screen.getByText('Project-wide')).toBeInTheDocument();
    expect(screen.getByText('Deleted user')).toBeInTheDocument();

    // Expand Created event
    const createdBtn = screen.getByRole('button', { name: /Created.*max_retries/i });
    await user.click(createdBtn);
    expect(createdBtn).toHaveAttribute('aria-expanded', 'true');
    const createdDetails = document.getElementById(
      createdBtn.getAttribute('aria-controls'),
    );
    expect(within(createdDetails).getByText('Retry budget')).toBeInTheDocument();
    expect(within(createdDetails).getByText('0')).toBeInTheDocument();

    // Expand description-only Updated event
    const updatedBtn = screen.getByRole('button', { name: /Updated.*dark_mode/i });
    await user.click(updatedBtn);
    const updatedDetails = document.getElementById(
      updatedBtn.getAttribute('aria-controls'),
    );
    expect(within(updatedDetails).getByText('empty string')).toBeInTheDocument();
    expect(within(updatedDetails).getByText('Theme toggle')).toBeInTheDocument();

    // Expand Deleted event
    const deletedBtn = screen.getByRole('button', {
      name: /Deleted.*welcome_message/i,
    });
    await user.click(deletedBtn);
    const deletedDetails = document.getElementById(
      deletedBtn.getAttribute('aria-controls'),
    );
    expect(
      within(deletedDetails).getByText(/permanently deleted across all environments/i),
    ).toBeInTheDocument();
    expect(within(deletedDetails).getByText('empty string')).toBeInTheDocument();
    expect(within(deletedDetails).getByText('Welcome')).toBeInTheDocument();
  });

  it('persists server-side pagination and page size in URL', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/history`)) {
        const parsed = new URL(target);
        const page = Number(parsed.searchParams.get('page') ?? 1);
        const limit = Number(parsed.searchParams.get('limit') ?? 20);
        const total = 25;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              events: [{ ...EVENT_CREATED, id: `evt-${page}-${limit}` }],
              pagination: { total, page, limit, totalPages: Math.ceil(total / limit) },
            },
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

    const { router } = renderApp([`/projects/${PROJECT_1.id}/history?page=1&limit=10`]);

    expect(await screen.findByText('Page 1 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Page 2 of 3')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=2&limit=10');

    await user.selectOptions(screen.getByLabelText('Per page'), '50');
    expect(await screen.findByText('Page 1 of 1')).toBeInTheDocument();
    expect(router.state.location.search).toBe('?page=1&limit=50');

    expect(
      fetchSpy.mock.calls.some(([url]) =>
        String(url).includes('/history?page=1&limit=50'),
      ),
    ).toBe(true);
  });

  it('handles empty history, out-of-range pages, and network retry recovery', async () => {
    const user = userEvent.setup();
    let mode = 'error';

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/history`)) {
        if (mode === 'error') {
          mode = 'empty';
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (mode === 'empty') {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: {
                events: [],
                pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
              },
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              events: [],
              pagination: { total: 5, page: 9, limit: 20, totalPages: 1 },
            },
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

    const view1 = renderApp([`/projects/${PROJECT_1.id}/history`]);
    expect(await screen.findByText('Unable to load audit history')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No audit history yet')).toBeInTheDocument();
    view1.unmount();

    mode = 'out-of-range';
    renderApp([`/projects/${PROJECT_1.id}/history?page=9&limit=20`]);
    expect(await screen.findByText('Page out of range')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go to page 1' })).toBeInTheDocument();
  });

  it('isolates history cache by user and navigates from dashboard View all activity link', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      historyKeys.list(USER_A.id, PROJECT_1.id, { page: 1, limit: 20 }),
      {
        events: [EVENT_CREATED],
        pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
      },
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
            data: {
              environment: 'development',
              projectCount: 1,
              counts: {
                featureFlags: { total: 0, enabled: 0, disabled: 0 },
                configurations: { total: 0 },
              },
              recentChanges: [],
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/history`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              events: [],
              pagination: { total: 0, page: 1, limit: 20, totalPages: 0 },
            },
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

    const { router } = renderApp([`/projects/${PROJECT_1.id}/overview`], queryClient);

    await user.click(await screen.findByRole('link', { name: 'View all activity' }));
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_1.id}/history`);
    expect(await screen.findByText('No audit history yet')).toBeInTheDocument();
    expect(screen.queryByText('max_retries')).not.toBeInTheDocument();
  });

  it('invalidates project history cache after a setting mutation', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const flag = {
      id: '707f1f77bcf86cd799439001',
      projectId: PROJECT_1.id,
      key: 'dark_mode',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Enable dark theme',
      values: { development: false, staging: false, production: false },
      createdAt: '2026-12-25T12:00:00.000Z',
      updatedAt: '2026-12-25T12:05:00.000Z',
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              setting: {
                ...flag,
                values: { ...flag.values, staging: true },
              },
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [flag] } }),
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

    renderApp([`/projects/${PROJECT_1.id}/flags`], queryClient);
    const stagingSwitch = (
      await screen.findAllByRole('switch', { name: 'Toggle dark_mode in staging (OFF)' })
    )[0];

    await user.click(stagingSwitch);

    await waitFor(() => {
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: historyKeys.project(USER_A.id, PROJECT_1.id),
      });
    });
  });

  it('invalidates only the target project history cache for all remaining setting mutations', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(authKeys.me(), USER_A);
    const otherProjectId = '607f1f77bcf86cd7994390bb';
    const targetHistoryKey = historyKeys.list(USER_A.id, PROJECT_1.id, {
      page: 1,
      limit: 20,
    });
    const otherProjectHistoryKey = historyKeys.list(USER_A.id, otherProjectId, {
      page: 1,
      limit: 20,
    });
    const otherUserHistoryKey = historyKeys.list(USER_B.id, PROJECT_1.id, {
      page: 1,
      limit: 20,
    });

    const cachedPayload = {
      events: [EVENT_CREATED],
      pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
    };
    queryClient.setQueryData(targetHistoryKey, cachedPayload);
    queryClient.setQueryData(otherProjectHistoryKey, cachedPayload);
    queryClient.setQueryData(otherUserHistoryKey, cachedPayload);

    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    const flag = {
      id: '707f1f77bcf86cd799439001',
      projectId: PROJECT_1.id,
      key: 'beta_ui',
      kind: 'feature_flag',
      type: 'boolean',
      description: 'Beta UI',
      values: { development: false, staging: false, production: false },
      createdAt: '2026-12-25T12:00:00.000Z',
      updatedAt: '2026-12-25T12:05:00.000Z',
    };
    const config = {
      ...flag,
      id: '707f1f77bcf86cd799439002',
      key: 'retry_limit',
      kind: 'configuration',
      type: 'number',
      values: { development: 0, staging: 2, production: 5 },
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (init?.method === 'DELETE') {
        return Promise.resolve(
          jsonResponse({ success: true, data: { message: 'Setting deleted' } }),
        );
      }
      if (target.includes('/settings/retry_limit')) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { setting: config } }),
        );
      }
      if (target.includes('/settings/beta_ui')) {
        return Promise.resolve(jsonResponse({ success: true, data: { setting: flag } }));
      }
      if (init?.method === 'POST' && init.body?.includes('retry_limit')) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { setting: config } }, 201),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { setting: flag } }, 201),
      );
    });

    const wrapper = ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );

    const { result } = renderHook(
      () => ({
        createFlag: useCreateFeatureFlag(PROJECT_1.id),
        createConfig: useCreateConfiguration(PROJECT_1.id),
        updateValue: useUpdateConfigurationValue(PROJECT_1.id),
        updateDesc: useUpdateSettingDescription(PROJECT_1.id),
        removeSetting: useDeleteSetting(PROJECT_1.id),
      }),
      { wrapper },
    );

    const invocations = [
      () =>
        result.current.createFlag.mutateAsync({
          key: 'beta_ui',
          description: 'Beta UI',
          confirmProduction: true,
        }),
      () =>
        result.current.createConfig.mutateAsync({
          key: 'retry_limit',
          type: 'number',
          description: 'Retries',
          values: { development: 0, staging: 2, production: 5 },
          confirmProduction: true,
        }),
      () =>
        result.current.updateValue.mutateAsync({
          key: 'retry_limit',
          environment: 'development',
          value: 0,
          type: 'number',
        }),
      () =>
        result.current.updateDesc.mutateAsync({
          key: 'beta_ui',
          description: 'Updated',
        }),
      () =>
        result.current.removeSetting.mutateAsync({
          key: 'beta_ui',
          confirmProduction: true,
        }),
    ];

    for (const runMutation of invocations) {
      invalidateSpy.mockClear();
      await act(async () => {
        await runMutation();
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: historyKeys.project(USER_A.id, PROJECT_1.id),
      });
    }

    expect(queryClient.getQueryState(targetHistoryKey)?.isInvalidated).toBe(true);
    expect(queryClient.getQueryState(otherProjectHistoryKey)?.isInvalidated).toBe(false);
    expect(queryClient.getQueryState(otherUserHistoryKey)?.isInvalidated).toBe(false);
  });

  it('falls back to page 1 when URL page would overflow pagination offset', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/history`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              events: [EVENT_CREATED],
              pagination: { total: 1, page: 1, limit: 20, totalPages: 1 },
            },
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

    renderApp([`/projects/${PROJECT_1.id}/history?page=999999999999999&limit=20`]);

    expect(await screen.findByText('1 event')).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([url]) =>
        String(url).includes('/history?page=1&limit=20'),
      ),
    ).toBe(true);
  });
});
