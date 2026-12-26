import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';
import { projectKeys } from './projectKeys.js';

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
  description: 'Checkout and invoice configuration',
  ownerId: USER_A.id,
  createdAt: '2026-12-24T10:00:00.000Z',
  updatedAt: '2026-12-24T10:30:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function emptyDashboardResponse(environment = 'development') {
  return jsonResponse({
    success: true,
    data: {
      environment,
      projectCount: 2,
      counts: {
        featureFlags: { total: 0, enabled: 0, disabled: 0 },
        configurations: { total: 0 },
      },
      recentChanges: [],
    },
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

function renderApp(
  initialEntries = ['/dashboard'],
  queryClient = createTestQueryClient(),
) {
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

describe('Project workspace and application shell', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders first-project onboarding when user has no projects', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    renderApp(['/dashboard']);

    expect(
      await screen.findByRole('heading', { name: 'Create your first project' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Create your first project' }),
    ).toBeInTheDocument();

    // Upcoming navigation items are disabled rather than dead links.
    const sidebarNav = screen.getByRole('navigation', { name: 'Workspace navigation' });
    expect(
      within(sidebarNav).getByText('Feature Flags').closest('[aria-disabled]'),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(
      within(sidebarNav).getByText('Configurations').closest('[aria-disabled]'),
    ).toHaveAttribute('aria-disabled', 'true');
  });

  it('lists projects and navigates to /projects/:id/overview on selection', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1, PROJECT_2] } }),
      );
    });

    const { router } = renderApp(['/dashboard']);

    expect(await screen.findByText('SkillSwap API')).toBeInTheDocument();
    expect(screen.getByText('Billing Engine')).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'SkillSwap API' }));

    expect(
      await screen.findByRole('heading', { name: 'SkillSwap API' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_1.id}/overview`);
    expect(screen.getByText(PROJECT_1.id)).toBeInTheDocument();
    expect(screen.getByText('Flags for SkillSwap services')).toBeInTheDocument();
  });

  it('creates a project from the onboarding dialog and opens its workspace', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'POST' && target.endsWith('/projects')) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }, 201),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    const { router } = renderApp(['/dashboard']);

    await user.click(
      await screen.findByRole('button', { name: 'Create your first project' }),
    );

    const dialog = screen.getByRole('dialog', { name: 'Create project' });
    await user.type(within(dialog).getByLabelText(/Project name/i), '  SkillSwap API  ');
    await user.type(
      within(dialog).getByLabelText('Description'),
      'Flags for SkillSwap services',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }));

    expect(
      await screen.findByRole('heading', { name: 'SkillSwap API' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_1.id}/overview`);

    const postCall = fetchSpy.mock.calls.find(
      ([url, init]) => init?.method === 'POST' && String(url).endsWith('/projects'),
    );
    expect(JSON.parse(postCall[1].body)).toEqual({
      name: 'SkillSwap API',
      description: 'Flags for SkillSwap services',
    });
  });

  it('shows inline error on duplicate project name (409)', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'POST' && target.endsWith('/projects')) {
        return Promise.resolve(
          jsonResponse(
            {
              success: false,
              error: {
                code: 'PROJECT_NAME_ALREADY_EXISTS',
                message: 'A project with this name already exists',
              },
            },
            409,
          ),
        );
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    renderApp(['/dashboard']);
    await screen.findByText('SkillSwap API');

    await user.click(screen.getByRole('button', { name: /New project/i }));
    const dialog = screen.getByRole('dialog', { name: 'Create project' });
    await user.type(within(dialog).getByLabelText(/Project name/i), 'skillswap api');
    await user.click(within(dialog).getByRole('button', { name: 'Create project' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'A project with this name already exists.',
    );
  });

  it('edits project with partial PATCH payload and disables save when unchanged', async () => {
    const user = userEvent.setup();
    const updatedProject = {
      ...PROJECT_1,
      description: 'Updated description',
      updatedAt: '2026-12-26T08:00:00.000Z',
    };

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (init?.method === 'PATCH' && target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: updatedProject } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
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
    await screen.findByRole('heading', { name: 'SkillSwap API' });

    await user.click(screen.getByRole('button', { name: /Edit project/i }));
    const dialog = screen.getByRole('dialog', { name: 'Edit project' });
    const saveButton = within(dialog).getByRole('button', { name: 'Save changes' });

    expect(saveButton).toBeDisabled();

    const descriptionInput = within(dialog).getByLabelText('Description');
    await user.clear(descriptionInput);
    await user.type(descriptionInput, 'Updated description');

    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit project' }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText('Updated description')).toBeInTheDocument();

    const patchCall = fetchSpy.mock.calls.find(([, init]) => init?.method === 'PATCH');
    expect(JSON.parse(patchCall[1].body)).toEqual({
      description: 'Updated description',
    });
  });

  it('shows unavailable state for malformed ID and 404 inaccessible project', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.endsWith('/projects/607f1f77bcf86cd7994390ff')) {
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

    const invalidView = renderApp(['/projects/bad-id/overview']);
    expect(await screen.findByText('Project not found')).toBeInTheDocument();
    expect(screen.getByText('VALIDATION_ERROR')).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.some(([url]) => String(url).includes('/projects/bad-id')),
    ).toBe(false);
    invalidView.unmount();

    renderApp(['/projects/607f1f77bcf86cd7994390ff/overview']);
    expect(await screen.findByText('Project not found')).toBeInTheDocument();
    expect(screen.getByText('PROJECT_NOT_FOUND')).toBeInTheDocument();
  });

  it('recovers from network failure when retrying projects list', async () => {
    const user = userEvent.setup();
    let projectAttempt = 0;

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      projectAttempt += 1;
      if (projectAttempt === 1) {
        return Promise.reject(new TypeError('Failed to fetch'));
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { projects: [PROJECT_1] } }),
      );
    });

    renderApp(['/dashboard']);

    expect(await screen.findByText('Unable to load projects')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('SkillSwap API')).toBeInTheDocument();
  });

  it('redirects to /login and clears cache when project API returns 401', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(projectKeys.list(USER_A.id), [PROJECT_1], {
      updatedAt: Date.now() - 60_000,
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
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
    });

    const { router } = renderApp(['/dashboard'], queryClient);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(queryClient.getQueryData(projectKeys.list(USER_A.id))).toBeUndefined();
  });

  it('isolates cached project lists by user id', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(projectKeys.list(USER_A.id), [PROJECT_1]);

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_B } }));
      }
      return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
    });

    renderApp(['/dashboard'], queryClient);

    expect(
      await screen.findByRole('heading', { name: 'Create your first project' }),
    ).toBeInTheDocument();
    expect(screen.queryByText('SkillSwap API')).not.toBeInTheDocument();
  });

  it('switches projects via sidebar selector and supports sidebar collapse & logout', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.endsWith('/auth/logout') && init?.method === 'POST') {
        return Promise.resolve(
          jsonResponse({ success: true, data: { message: 'Logged out successfully' } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_2.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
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

    const { router } = renderApp([`/projects/${PROJECT_1.id}/overview`]);
    await screen.findByRole('heading', { name: 'SkillSwap API' });

    await user.click(screen.getByRole('button', { name: /Project selector:/i }));
    await user.click(screen.getByRole('option', { name: 'Billing Engine' }));

    expect(
      await screen.findByRole('heading', { name: 'Billing Engine' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_2.id}/overview`);

    const collapseButton = screen.getByRole('button', { name: 'Collapse sidebar' });
    await user.click(collapseButton);
    expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
  });

  it('keeps dialog focus stable while typing and restores focus on Escape', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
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
    await screen.findByRole('heading', { name: 'SkillSwap API' });

    const editButton = screen.getByRole('button', { name: /Edit project/i });
    await user.click(editButton);

    const dialog = screen.getByRole('dialog', { name: 'Edit project' });
    const descriptionInput = within(dialog).getByLabelText('Description');
    await user.click(descriptionInput);
    await user.type(descriptionInput, ' extra');

    expect(descriptionInput).toHaveFocus();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(
        screen.queryByRole('dialog', { name: 'Edit project' }),
      ).not.toBeInTheDocument();
    });
    expect(editButton).toHaveFocus();
  });

  it('clears copied project ID indicator when switching projects', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_A } }));
      }
      if (target.includes(`/projects/${PROJECT_1.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
      }
      if (target.endsWith(`/projects/${PROJECT_1.id}`)) {
        return Promise.resolve(
          jsonResponse({ success: true, data: { project: PROJECT_1 } }),
        );
      }
      if (target.includes(`/projects/${PROJECT_2.id}/dashboard`)) {
        const env = new URL(target).searchParams.get('environment') ?? 'development';
        return Promise.resolve(emptyDashboardResponse(env));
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

    renderApp([`/projects/${PROJECT_1.id}/overview`]);
    await screen.findByRole('heading', { name: 'SkillSwap API' });

    await user.click(screen.getByRole('button', { name: 'Copy project ID' }));
    expect(writeText).toHaveBeenCalledWith(PROJECT_1.id);
    expect(screen.getByRole('button', { name: 'Project ID copied' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Project selector:/i }));
    await user.click(screen.getByRole('option', { name: 'Billing Engine' }));

    expect(
      await screen.findByRole('heading', { name: 'Billing Engine' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy project ID' })).toBeInTheDocument();
  });
});
