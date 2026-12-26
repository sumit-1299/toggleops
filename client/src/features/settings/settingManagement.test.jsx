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

const USER_B = {
  id: '507f1f77bcf86cd799439022',
  name: 'Grace Hopper',
  email: 'grace@example.com',
  createdAt: '2026-12-25T12:00:00.000Z',
};

const PROJECT_1 = {
  id: '607f1f77bcf86cd7994390aa',
  name: 'SkillSwap API',
  description: 'Settings for SkillSwap',
  ownerId: USER_A.id,
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const PROJECT_2 = {
  id: '607f1f77bcf86cd7994390bb',
  name: 'Billing Engine',
  description: 'Settings for Billing',
  ownerId: USER_A.id,
  createdAt: '2026-12-24T12:00:00.000Z',
  updatedAt: '2026-12-24T12:05:00.000Z',
};

const FLAG = {
  id: '707f1f77bcf86cd799439001',
  projectId: PROJECT_1.id,
  key: 'dark_mode',
  kind: 'feature_flag',
  type: 'boolean',
  description: 'Initial flag description',
  values: { development: false, staging: true, production: false },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG = {
  id: '707f1f77bcf86cd799439002',
  projectId: PROJECT_1.id,
  key: 'welcome_message',
  kind: 'configuration',
  type: 'string',
  description: 'Homepage banner',
  values: { development: '', staging: 'Hi', production: 'Welcome' },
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

describe('Setting description editing and safe deletion', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('edits and clears feature flag description with exact PATCH payload and no prod confirm', async () => {
    const user = userEvent.setup();
    let currentDescription = FLAG.description;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'PATCH' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings/${FLAG.key}/description`)
      ) {
        const body = JSON.parse(init.body);
        currentDescription = body.description;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              setting: {
                ...FLAG,
                description: currentDescription,
                updatedAt: '2026-12-26T12:00:00.000Z',
              },
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { settings: [{ ...FLAG, description: currentDescription }] },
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

    await user.click(
      (
        await screen.findAllByRole('button', { name: 'Edit description for dark_mode' })
      )[0],
    );
    const dialog = screen.getByRole('dialog', { name: 'Edit description' });
    const saveButton = within(dialog).getByRole('button', { name: 'Save description' });

    // No-op save disabled
    expect(saveButton).toBeDisabled();

    // Update description
    const textarea = within(dialog).getByLabelText('Description');
    await user.clear(textarea);
    await user.type(textarea, '  Updated flag note  ');
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit description' }),
      ).not.toBeInTheDocument();
    });
    expect(
      (await screen.findAllByText('Updated flag note')).length,
    ).toBeGreaterThanOrEqual(1);

    // Clear description
    await user.click(
      screen.getAllByRole('button', { name: 'Edit description for dark_mode' })[0],
    );
    const clearDialog = screen.getByRole('dialog', { name: 'Edit description' });
    await user.clear(within(clearDialog).getByLabelText('Description'));
    await user.click(
      within(clearDialog).getByRole('button', { name: 'Save description' }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit description' }),
      ).not.toBeInTheDocument();
    });

    const patchCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCalls[0][1].body)).toEqual({
      description: 'Updated flag note',
    });
    expect(JSON.parse(patchCalls[1][1].body)).toEqual({ description: '' });
  });

  it('edits configuration description and enforces 500-character limit', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH') {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { setting: { ...CONFIG, description: 'New copy' } },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [CONFIG] } }),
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`]);
    await user.click(
      (
        await screen.findAllByRole('button', {
          name: 'Edit description for welcome_message',
        })
      )[0],
    );

    const dialog = screen.getByRole('dialog', { name: 'Edit description' });
    const textarea = within(dialog).getByLabelText('Description');
    const saveButton = within(dialog).getByRole('button', { name: 'Save description' });

    await user.clear(textarea);
    await user.type(textarea, 'x'.repeat(501));
    expect(saveButton).toBeDisabled();

    await user.clear(textarea);
    await user.type(textarea, 'New copy');
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit description' }),
      ).not.toBeInTheDocument();
    });

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({ description: 'New copy' });
  });

  it('safely deletes a feature flag after exact key + checkbox, clears detail cache, and shows empty state', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    const detailKey = settingKeys.detail(USER_A.id, PROJECT_1.id, FLAG.key);
    const otherProjectKey = settingKeys.detail(USER_A.id, PROJECT_2.id, 'other_flag');
    const otherUserKey = settingKeys.detail(USER_B.id, PROJECT_1.id, FLAG.key);
    queryClient.setQueryData(detailKey, FLAG);
    queryClient.setQueryData(otherProjectKey, { ...FLAG, projectId: PROJECT_2.id });
    queryClient.setQueryData(otherUserKey, FLAG);

    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries');
    let deleted = false;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'DELETE' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings/${FLAG.key}`)
      ) {
        deleted = true;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { message: 'Setting deleted successfully' },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { settings: deleted ? [] : [FLAG] },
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

    renderApp([`/projects/${PROJECT_1.id}/flags`], queryClient);
    await user.click(
      (await screen.findAllByRole('button', { name: 'Delete dark_mode' }))[0],
    );

    const dialog = screen.getByRole('dialog', { name: 'Delete setting' });
    const cancelButton = within(dialog).getByRole('button', { name: 'Cancel' });
    const deleteButton = within(dialog).getByRole('button', { name: 'Delete setting' });

    expect(cancelButton).toHaveFocus();
    expect(deleteButton).toBeDisabled();

    // Escape sends no DELETE request
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Delete setting' }),
      ).not.toBeInTheDocument();
    });
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'DELETE')).toBe(false);

    // Re-open, test mismatched key & missing checkbox
    await user.click(screen.getAllByRole('button', { name: 'Delete dark_mode' })[0]);
    const reopen = screen.getByRole('dialog', { name: 'Delete setting' });
    expect(
      within(reopen).getByText(/Audit history will be retained/i),
    ).toBeInTheDocument();

    const confirmInput = within(reopen).getByLabelText('Type dark_mode to confirm');
    const checkbox = within(reopen).getByRole('checkbox');
    const confirmDelete = within(reopen).getByRole('button', { name: 'Delete setting' });

    await user.type(confirmInput, 'wrong_key');
    await user.click(checkbox);
    expect(confirmDelete).toBeDisabled();

    await user.clear(confirmInput);
    await user.type(confirmInput, 'dark_mode');
    await user.click(checkbox); // uncheck
    expect(confirmDelete).toBeDisabled();

    await user.click(checkbox); // check
    expect(confirmDelete).toBeEnabled();
    await user.click(confirmDelete);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Delete setting' }),
      ).not.toBeInTheDocument();
    });
    expect(await screen.findByText('No feature flags yet')).toBeInTheDocument();

    const deleteCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'DELETE');
    expect(JSON.parse(deleteCall[1].body)).toEqual({ confirmProduction: true });

    expect(queryClient.getQueryData(detailKey)).toBeUndefined();
    expect(queryClient.getQueryData(otherProjectKey)).toBeDefined();
    expect(queryClient.getQueryData(otherUserKey)).toBeDefined();
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: settingKeys.project(USER_A.id, PROJECT_1.id),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.project(USER_A.id, PROJECT_1.id),
    });
  });

  it('deletes a configuration displaying falsy values, prevents double submit, and preserves data on error', async () => {
    const user = userEvent.setup();
    let resolveDelete;
    let attempt = 0;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'DELETE') {
        attempt += 1;
        if (attempt === 1) {
          return new Promise((resolve) => {
            resolveDelete = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { message: 'Setting deleted successfully' },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { settings: attempt >= 2 ? [] : [CONFIG] },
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`]);
    await user.click(
      (await screen.findAllByRole('button', { name: 'Delete welcome_message' }))[0],
    );

    const dialog = screen.getByRole('dialog', { name: 'Delete setting' });
    expect(within(dialog).getByText('empty string')).toBeInTheDocument();

    await user.type(
      within(dialog).getByLabelText('Type welcome_message to confirm'),
      'welcome_message',
    );
    await user.click(within(dialog).getByRole('checkbox'));

    const deleteButton = within(dialog).getByRole('button', { name: 'Delete setting' });
    await user.click(deleteButton);
    await user.click(deleteButton);
    expect(
      fetchSpy.mock.calls.filter(([, init]) => init?.method === 'DELETE'),
    ).toHaveLength(1);

    // Fail first attempt -> data remains, error alert visible
    resolveDelete(
      jsonResponse(
        {
          success: false,
          error: { code: 'INTERNAL_SERVER_ERROR', message: 'Delete failed' },
        },
        500,
      ),
    );
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByText('welcome_message').length).toBeGreaterThanOrEqual(1);

    // Retry succeeds
    await user.click(within(dialog).getByRole('button', { name: 'Delete setting' }));
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Delete setting' }),
      ).not.toBeInTheDocument();
    });
    expect(await screen.findByText('No configurations yet')).toBeInTheDocument();
  });

  it('clears stale delete dialog on project switch and redirects to /login on 401', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'DELETE') {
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
          jsonResponse({ success: true, data: { settings: [FLAG] } }),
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
    await user.click(
      (await screen.findAllByRole('button', { name: 'Delete dark_mode' }))[0],
    );
    expect(screen.getByRole('dialog', { name: 'Delete setting' })).toBeInTheDocument();

    await act(async () => {
      await router.navigate(`/projects/${PROJECT_2.id}/flags`);
    });
    expect(
      screen.queryByRole('dialog', { name: 'Delete setting' }),
    ).not.toBeInTheDocument();

    await act(async () => {
      await router.navigate(`/projects/${PROJECT_1.id}/flags`);
    });
    await user.click(
      (await screen.findAllByRole('button', { name: 'Delete dark_mode' }))[0],
    );
    const dialog = screen.getByRole('dialog', { name: 'Delete setting' });
    await user.type(
      within(dialog).getByLabelText('Type dark_mode to confirm'),
      'dark_mode',
    );
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(within(dialog).getByRole('button', { name: 'Delete setting' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
  });
});
