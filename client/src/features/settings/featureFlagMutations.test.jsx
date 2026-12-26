import { act, render, screen, waitFor, within } from '@testing-library/react';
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

const PROJECT_1 = {
  id: '607f1f77bcf86cd7994390aa',
  name: 'SkillSwap API',
  description: 'Flags for SkillSwap',
  ownerId: USER_A.id,
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const PROJECT_2 = {
  id: '607f1f77bcf86cd7994390bb',
  name: 'Billing Engine',
  description: 'Billing flags',
  ownerId: USER_A.id,
  createdAt: '2026-12-24T12:00:00.000Z',
  updatedAt: '2026-12-24T12:05:00.000Z',
};

const BASE_FLAG = {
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

describe('Feature flag creation and toggling workflows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a feature flag with exact payload and invalidates settings and dashboard caches', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');

    let created = false;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'POST' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings`)
      ) {
        created = true;
        return Promise.resolve(
          jsonResponse({ success: true, data: { setting: BASE_FLAG } }, 201),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: created ? [BASE_FLAG] : [] } }),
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
    const createButtons = await screen.findAllByRole('button', {
      name: 'Create feature flag',
    });
    await user.click(createButtons[0]);

    const dialog = screen.getByRole('dialog', { name: 'Create feature flag' });
    const checkbox = within(dialog).getByRole('checkbox');
    expect(checkbox).not.toBeChecked();

    await user.type(within(dialog).getByLabelText(/Flag key/i), 'dark_mode');
    await user.type(within(dialog).getByLabelText('Description'), 'Enable dark theme');
    await user.click(checkbox);
    await user.click(within(dialog).getByRole('button', { name: 'Create feature flag' }));

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create feature flag' }),
      ).not.toBeInTheDocument();
    });
    expect((await screen.findAllByText('dark_mode')).length).toBeGreaterThanOrEqual(1);

    const postCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(postCall[1].body)).toEqual({
      key: 'dark_mode',
      kind: 'feature_flag',
      description: 'Enable dark theme',
      confirmProduction: true,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: settingKeys.project(USER_A.id, PROJECT_1.id),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.project(USER_A.id, PROJECT_1.id),
    });
  });

  it('validates invalid key, long description, and missing production confirmation', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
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

    renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const createButtons = await screen.findAllByRole('button', {
      name: 'Create feature flag',
    });
    await user.click(createButtons[0]);

    const dialog = screen.getByRole('dialog', { name: 'Create feature flag' });
    await user.type(within(dialog).getByLabelText(/Flag key/i), 'Bad-Key');
    await user.type(within(dialog).getByLabelText('Description'), 'a'.repeat(501));
    await user.click(within(dialog).getByRole('button', { name: 'Create feature flag' }));

    expect(
      await within(dialog).findByText(/Key must start with a lowercase letter/i),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Description must not exceed 500 characters'),
    ).toBeInTheDocument();
    expect(
      within(dialog).getByText('Confirm that this flag will be created in production'),
    ).toBeInTheDocument();
  });

  it('shows inline error on duplicate flag key (409)', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'POST' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings`)
      ) {
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: {
                code: 'SETTING_KEY_ALREADY_EXISTS',
                message: 'A setting with this key already exists in this project',
              },
            },
            409,
          ),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [BASE_FLAG] } }),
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

    renderApp([`/projects/${PROJECT_1.id}/flags`]);
    await user.click(await screen.findByRole('button', { name: 'Create feature flag' }));

    const dialog = screen.getByRole('dialog', { name: 'Create feature flag' });
    await user.type(within(dialog).getByLabelText(/Flag key/i), 'dark_mode');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Create feature flag' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A flag or configuration with this key already exists in this project.',
    );
  });

  it('toggles staging directly without confirmProduction and syncs filtered list', async () => {
    const user = userEvent.setup();
    let stagingEnabled = false;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'PATCH' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings/dark_mode/value`)
      ) {
        stagingEnabled = true;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              setting: {
                ...BASE_FLAG,
                values: { development: false, staging: true, production: false },
              },
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              settings: [
                {
                  ...BASE_FLAG,
                  values: {
                    development: false,
                    staging: stagingEnabled,
                    production: false,
                  },
                },
              ],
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

    renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const switches = await screen.findAllByRole('switch', {
      name: 'Toggle dark_mode in staging (OFF)',
    });

    switches[0].focus();
    await user.keyboard(' ');

    await waitFor(() => {
      expect(
        screen.getAllByRole('switch', { name: 'Toggle dark_mode in staging (ON)' })
          .length,
      ).toBeGreaterThanOrEqual(1);
    });

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({
      environment: 'staging',
      value: true,
    });
  });

  it('requires confirmation dialog for production toggle and sends no request on cancel', async () => {
    const user = userEvent.setup();
    let prodEnabled = false;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'PATCH' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings/dark_mode/value`)
      ) {
        prodEnabled = true;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              setting: {
                ...BASE_FLAG,
                values: { development: false, staging: false, production: true },
              },
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              settings: [
                {
                  ...BASE_FLAG,
                  values: {
                    development: false,
                    staging: false,
                    production: prodEnabled,
                  },
                },
              ],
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

    renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const prodSwitches = await screen.findAllByRole('switch', {
      name: 'Toggle dark_mode in production (OFF)',
    });

    // Open and cancel via Escape
    await user.click(prodSwitches[0]);
    const dialog = screen.getByRole('dialog', { name: 'Confirm production change' });
    expect(within(dialog).getByText('SkillSwap API')).toBeInTheDocument();
    expect(within(dialog).getByText('dark_mode')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Confirm production change' }),
      ).not.toBeInTheDocument();
    });
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);

    // Re-open and confirm
    await user.click(
      screen.getAllByRole('switch', { name: 'Toggle dark_mode in production (OFF)' })[0],
    );
    const confirmDialog = screen.getByRole('dialog', {
      name: 'Confirm production change',
    });
    await user.click(
      within(confirmDialog).getByRole('button', { name: 'Confirm production change' }),
    );

    await waitFor(() => {
      expect(
        screen.getAllByRole('switch', { name: 'Toggle dark_mode in production (ON)' })
          .length,
      ).toBeGreaterThanOrEqual(1);
    });

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({
      environment: 'production',
      value: true,
      confirmProduction: true,
    });
  });

  it('preserves previous value on failed toggle and prevents duplicate requests while pending', async () => {
    const user = userEvent.setup();
    let resolvePatch;
    const patchPromise = new Promise((resolve) => {
      resolvePatch = resolve;
    });

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH') {
        return patchPromise;
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [BASE_FLAG] } }),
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

    renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const devSwitches = await screen.findAllByRole('switch', {
      name: 'Toggle dark_mode in development (OFF)',
    });
    const stagingSwitches = screen.getAllByRole('switch', {
      name: 'Toggle dark_mode in staging (OFF)',
    });

    await user.click(devSwitches[0]);
    await user.click(stagingSwitches[0]);

    const patchCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(patchCalls).toHaveLength(1);
    expect(stagingSwitches[0]).toBeDisabled();

    resolvePatch(
      jsonResponse(
        {
          success: false,
          error: { code: 'INTERNAL_SERVER_ERROR', message: 'Database error' },
        },
        500,
      ),
    );

    await waitFor(() => {
      expect(stagingSwitches[0]).toBeEnabled();
    });
    expect(
      screen.getAllByRole('switch', { name: 'Toggle dark_mode in development (OFF)' })[0],
    ).toHaveAttribute('aria-checked', 'false');
  });

  it('clears cache and redirects to /login when toggle returns 401', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH') {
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
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [BASE_FLAG] } }),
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
    const devSwitches = await screen.findAllByRole('switch', {
      name: 'Toggle dark_mode in development (OFF)',
    });

    await user.click(devSwitches[0]);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
  });

  it('prevents stale production confirmation from targeting another project after switch', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [BASE_FLAG] } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_2.id}/settings`)) {
        return Promise.resolve(jsonResponse({ success: true, data: { settings: [] } }));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_2.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_2 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1, PROJECT_2] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const prodSwitches = await screen.findAllByRole('switch', {
      name: 'Toggle dark_mode in production (OFF)',
    });

    await user.click(prodSwitches[0]);
    expect(
      screen.getByRole('dialog', { name: 'Confirm production change' }),
    ).toBeInTheDocument();

    // Navigate directly to Project 2
    await act(async () => {
      await router.navigate(`/projects/${PROJECT_2.id}/flags`);
    });

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Confirm production change' }),
      ).not.toBeInTheDocument();
    });

    // Returning to Project 1 must not reopen the stale confirmation dialog.
    await act(async () => {
      await router.navigate(`/projects/${PROJECT_1.id}/flags`);
    });
    expect(
      screen.queryByRole('dialog', { name: 'Confirm production change' }),
    ).not.toBeInTheDocument();
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);
  });

  it('scopes pending toggle state by projectId so same key in another project stays enabled', async () => {
    const user = userEvent.setup();
    let resolvePatch;
    const project2Flag = {
      ...BASE_FLAG,
      id: '707f1f77bcf86cd799439099',
      projectId: PROJECT_2.id,
    };

    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH') {
        return new Promise((resolve) => {
          resolvePatch = resolve;
        });
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [BASE_FLAG] } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_2.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [project2Flag] } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      if (target.endsWith(`/projects/${PROJECT_2.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_2 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1, PROJECT_2] } }),
      );
    });

    const { router } = renderApp([`/projects/${PROJECT_1.id}/flags`]);
    const p1Dev = (
      await screen.findAllByRole('switch', {
        name: 'Toggle dark_mode in development (OFF)',
      })
    )[0];
    await user.click(p1Dev);
    expect(p1Dev).toBeDisabled();

    await act(async () => {
      await router.navigate(`/projects/${PROJECT_2.id}/flags`);
    });

    const p2Dev = (
      await screen.findAllByRole('switch', {
        name: 'Toggle dark_mode in development (OFF)',
      })
    )[0];
    expect(p2Dev).toBeEnabled();

    await act(async () => {
      resolvePatch(
        jsonResponse({
          success: true,
          data: {
            setting: {
              ...BASE_FLAG,
              values: { development: true, staging: false, production: false },
            },
          },
        }),
      );
    });
  });
});
