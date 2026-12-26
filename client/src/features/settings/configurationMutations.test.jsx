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

const CONFIG_NUMBER = {
  id: '707f1f77bcf86cd799439101',
  projectId: PROJECT_1.id,
  key: 'max_upload_size',
  kind: 'configuration',
  type: 'number',
  description: 'Maximum upload size in MB',
  values: { development: 100, staging: 50, production: 20 },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_STRING = {
  id: '707f1f77bcf86cd799439102',
  projectId: PROJECT_1.id,
  key: 'welcome_message',
  kind: 'configuration',
  type: 'string',
  description: 'Banner copy',
  values: { development: '', staging: 'Hello', production: 'Welcome' },
  createdAt: '2026-12-25T12:00:00.000Z',
  updatedAt: '2026-12-25T12:05:00.000Z',
};

const CONFIG_BOOL = {
  id: '707f1f77bcf86cd799439103',
  projectId: PROJECT_1.id,
  key: 'enable_cache',
  kind: 'configuration',
  type: 'boolean',
  description: 'Cache toggle',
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

describe('Configuration creation and editing workflows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a number configuration with 0, negative, and decimal values and invalidates caches', async () => {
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
          jsonResponse(
            {
              success: true,
              data: {
                setting: {
                  ...CONFIG_NUMBER,
                  values: { development: 0, staging: -2.5, production: 20 },
                },
              },
            },
            201,
          ),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { settings: created ? [CONFIG_NUMBER] : [] },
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`], queryClient);
    const createButtons = await screen.findAllByRole('button', {
      name: 'Create configuration',
    });
    await user.click(createButtons[0]);

    const dialog = screen.getByRole('dialog', { name: 'Create configuration' });
    await user.type(
      within(dialog).getByLabelText(/Configuration key/i),
      'max_upload_size',
    );
    await user.click(within(dialog).getByRole('radio', { name: 'Number' }));

    const numberInputs = within(dialog).getAllByPlaceholderText('e.g. 0, -5, 3.14');
    await user.type(numberInputs[0], '0');
    await user.type(numberInputs[1], '-2.5');
    await user.type(numberInputs[2], '20');
    await user.type(
      within(dialog).getByLabelText('Description'),
      'Maximum upload size in MB',
    );
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Create configuration' }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create configuration' }),
      ).not.toBeInTheDocument();
    });

    const postCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'POST');
    expect(JSON.parse(postCall[1].body)).toEqual({
      key: 'max_upload_size',
      kind: 'configuration',
      type: 'number',
      description: 'Maximum upload size in MB',
      values: { development: 0, staging: -2.5, production: 20 },
      confirmProduction: true,
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: settingKeys.project(USER_A.id, PROJECT_1.id),
    });
    expect(invalidateSpy).toHaveBeenCalledWith({
      queryKey: dashboardKeys.project(USER_A.id, PROJECT_1.id),
    });
  });

  it('creates string (preserving empty string & whitespace) and boolean configurations', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'POST' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings`)
      ) {
        const body = JSON.parse(init.body);
        return Promise.resolve(
          jsonResponse(
            {
              success: true,
              data: {
                setting: body.type === 'boolean' ? CONFIG_BOOL : CONFIG_STRING,
              },
            },
            201,
          ),
        );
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`]);

    // 1. String configuration with empty string and padded whitespace
    await user.click(
      (await screen.findAllByRole('button', { name: 'Create configuration' }))[0],
    );
    let dialog = screen.getByRole('dialog', { name: 'Create configuration' });
    await user.type(
      within(dialog).getByLabelText(/Configuration key/i),
      'welcome_message',
    );
    const textInputs = within(dialog).getAllByPlaceholderText(
      'Leave blank for empty string',
    );
    await user.type(textInputs[1], '  hi  ');
    await user.type(textInputs[2], 'Welcome');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Create configuration' }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create configuration' }),
      ).not.toBeInTheDocument();
    });

    // 2. Boolean configuration preserving false
    await user.click(screen.getAllByRole('button', { name: 'Create configuration' })[0]);
    dialog = screen.getByRole('dialog', { name: 'Create configuration' });
    await user.type(within(dialog).getByLabelText(/Configuration key/i), 'enable_cache');
    await user.click(within(dialog).getByRole('radio', { name: 'Boolean' }));
    const trueButtons = within(dialog).getAllByRole('radio', { name: 'true' });
    await user.click(trueButtons[1]); // staging = true; dev & prod remain false
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Create configuration' }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Create configuration' }),
      ).not.toBeInTheDocument();
    });

    const postCalls = fetchSpy.mock.calls.filter(([, init]) => init?.method === 'POST');
    expect(JSON.parse(postCalls[0][1].body).values).toEqual({
      development: '',
      staging: '  hi  ',
      production: 'Welcome',
    });
    expect(JSON.parse(postCalls[1][1].body)).toEqual({
      key: 'enable_cache',
      kind: 'configuration',
      type: 'boolean',
      values: { development: false, staging: true, production: false },
      confirmProduction: true,
    });
  });

  it('rejects empty/invalid numbers, missing confirmation, and resets values on type change', async () => {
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`]);
    await user.click(
      (await screen.findAllByRole('button', { name: 'Create configuration' }))[0],
    );

    const dialog = screen.getByRole('dialog', { name: 'Create configuration' });
    await user.type(within(dialog).getByLabelText(/Configuration key/i), 'timeout_ms');

    // Type string value and check confirmation checkbox, then switch to Number
    const stringInputs = within(dialog).getAllByPlaceholderText(
      'Leave blank for empty string',
    );
    await user.type(stringInputs[0], 'hello');
    const checkbox = within(dialog).getByRole('checkbox');
    await user.click(checkbox);
    expect(checkbox).toBeChecked();

    await user.click(within(dialog).getByRole('radio', { name: 'Number' }));
    expect(checkbox).not.toBeChecked();

    const numberInputs = within(dialog).getAllByPlaceholderText('e.g. 0, -5, 3.14');
    expect(numberInputs[0]).toHaveValue('');
    await user.type(numberInputs[1], 'not-a-number');
    await user.type(numberInputs[2], '1e999');

    await user.click(
      within(dialog).getByRole('button', { name: 'Create configuration' }),
    );

    expect(
      await within(dialog).findByText('Number value is required'),
    ).toBeInTheDocument();
    expect(within(dialog).getByText('Enter a valid finite number')).toBeInTheDocument();
    expect(within(dialog).getByText('Number must be finite')).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        'Confirm that this configuration will be created in production',
      ),
    ).toBeInTheDocument();
  });

  it('shows inline error on duplicate key (409 SETTING_KEY_ALREADY_EXISTS)', async () => {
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
          jsonResponse({ success: true, data: { settings: [CONFIG_STRING] } }),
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
    await user.click(await screen.findByRole('button', { name: 'Create configuration' }));

    const dialog = screen.getByRole('dialog', { name: 'Create configuration' });
    await user.type(within(dialog).getByLabelText(/Configuration key/i), 'dark_mode');
    await user.click(within(dialog).getByRole('checkbox'));
    await user.click(
      within(dialog).getByRole('button', { name: 'Create configuration' }),
    );

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A flag or configuration with this key already exists in this project.',
    );
  });

  it('edits staging number value, disables unchanged save, and preserves previous value on failure', async () => {
    const user = userEvent.setup();
    let shouldFail = true;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (
        init?.method === 'PATCH' &&
        target.endsWith(`/projects/${PROJECT_1.id}/settings/max_upload_size/value`)
      ) {
        if (shouldFail) {
          shouldFail = false;
          return Promise.resolve(
            jsonResponse(
              {
                success: false,
                error: { code: 'INTERNAL_SERVER_ERROR', message: 'Server error' },
              },
              500,
            ),
          );
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              setting: {
                ...CONFIG_NUMBER,
                values: { ...CONFIG_NUMBER.values, staging: 75 },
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
                shouldFail
                  ? CONFIG_NUMBER
                  : {
                      ...CONFIG_NUMBER,
                      values: { ...CONFIG_NUMBER.values, staging: 75 },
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

    renderApp([`/projects/${PROJECT_1.id}/configurations`]);
    const editButtons = await screen.findAllByRole('button', {
      name: 'Edit max_upload_size in staging',
    });
    await user.click(editButtons[0]);

    const dialog = screen.getByRole('dialog', { name: 'Edit configuration value' });
    const saveButton = within(dialog).getByRole('button', { name: 'Save value' });
    expect(saveButton).toBeDisabled();

    const valueInput = within(dialog).getByLabelText('New value');
    await user.clear(valueInput);
    await user.type(valueInput, '75');
    expect(saveButton).toBeEnabled();

    // First attempt fails -> dialog shows error, value stays 50
    await user.click(saveButton);
    expect(await within(dialog).findByRole('alert')).toBeInTheDocument();
    expect(screen.getAllByText('50').length).toBeGreaterThanOrEqual(1);

    // Retry succeeds -> exact JSON number sent
    await user.click(saveButton);
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit configuration value' }),
      ).not.toBeInTheDocument();
    });

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({ environment: 'staging', value: 75 });
  });

  it('requires confirmation dialog for production configuration edits and cancels cleanly', async () => {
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
            data: {
              setting: {
                ...CONFIG_NUMBER,
                values: { ...CONFIG_NUMBER.values, production: 30 },
              },
            },
          }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/settings`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { settings: [CONFIG_NUMBER] } }),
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
    const editProd = (
      await screen.findAllByRole('button', {
        name: 'Edit max_upload_size in production',
      })
    )[0];

    await user.click(editProd);
    const editDialog = screen.getByRole('dialog', { name: 'Edit configuration value' });
    const valueInput = within(editDialog).getByLabelText('New value');
    await user.clear(valueInput);
    await user.type(valueInput, '30');
    await user.click(
      within(editDialog).getByRole('button', { name: 'Continue to confirm' }),
    );

    const confirmDialog = screen.getByRole('dialog', {
      name: 'Confirm production change',
    });
    expect(within(confirmDialog).getByText('SkillSwap API')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('max_upload_size')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('20')).toBeInTheDocument();
    expect(within(confirmDialog).getByText('30')).toBeInTheDocument();
    expect(within(confirmDialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();

    // Cancel sends no PATCH
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Confirm production change' }),
      ).not.toBeInTheDocument();
    });
    expect(fetchSpy.mock.calls.some(([, init]) => init?.method === 'PATCH')).toBe(false);

    // Re-open and confirm
    await user.click(editProd);
    const editAgain = screen.getByRole('dialog', { name: 'Edit configuration value' });
    const inputAgain = within(editAgain).getByLabelText('New value');
    await user.clear(inputAgain);
    await user.type(inputAgain, '30');
    await user.click(
      within(editAgain).getByRole('button', { name: 'Continue to confirm' }),
    );
    await user.click(
      within(screen.getByRole('dialog', { name: 'Confirm production change' })).getByRole(
        'button',
        { name: 'Confirm production change' },
      ),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Confirm production change' }),
      ).not.toBeInTheDocument();
    });

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({
      environment: 'production',
      value: 30,
      confirmProduction: true,
    });
  });

  it('redirects to /login on 401 mutation and clears stale confirmation on project switch', async () => {
    const user = userEvent.setup();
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
          jsonResponse({ success: true, data: { settings: [CONFIG_BOOL] } }),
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

    const { router } = renderApp([`/projects/${PROJECT_1.id}/configurations`]);
    const editProd = (
      await screen.findAllByRole('button', { name: 'Edit enable_cache in production' })
    )[0];
    await user.click(editProd);
    const editDialog = screen.getByRole('dialog', { name: 'Edit configuration value' });
    await user.click(within(editDialog).getByRole('radio', { name: 'true' }));
    await user.click(
      within(editDialog).getByRole('button', { name: 'Continue to confirm' }),
    );

    expect(
      screen.getByRole('dialog', { name: 'Confirm production change' }),
    ).toBeInTheDocument();

    await act(async () => {
      await router.navigate(`/projects/${PROJECT_2.id}/configurations`);
    });
    expect(
      screen.queryByRole('dialog', { name: 'Confirm production change' }),
    ).not.toBeInTheDocument();

    await act(async () => {
      await router.navigate(`/projects/${PROJECT_1.id}/configurations`);
    });
    await user.click(
      (await screen.findAllByRole('button', { name: 'Edit enable_cache in staging' }))[0],
    );
    const stagingDialog = screen.getByRole('dialog', {
      name: 'Edit configuration value',
    });
    await user.click(within(stagingDialog).getByRole('radio', { name: 'false' }));
    await user.click(within(stagingDialog).getByRole('button', { name: 'Save value' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
  });
});
