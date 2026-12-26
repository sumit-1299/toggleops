import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';

const SAMPLE_USER = {
  id: '507f1f77bcf86cd799439011',
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  createdAt: '2026-12-25T12:00:00.000Z',
};

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function unauthorizedResponse() {
  return jsonResponse(
    {
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required' },
    },
    401,
  );
}

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 0 },
      mutations: { retry: false },
    },
  });
}

function renderApp(initialEntries = ['/'], queryClient = createTestQueryClient()) {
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

function getRequestInfo(mockFetch, index) {
  const [url, init] = mockFetch.mock.calls[index];
  return {
    url: String(url),
    method: init.method,
    credentials: init.credentials,
    body: init.body ? JSON.parse(init.body) : undefined,
  };
}

describe('Authentication pages and routing flows', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('redirects unauthenticated root visit to /login and renders login form & example preview', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(unauthorizedResponse());

    const { router } = renderApp(['/']);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByLabelText('Email address')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByText('Ship changes with confidence.')).toBeInTheDocument();
    expect(screen.getByText('Interactive example')).toBeInTheDocument();
  });

  it('validates missing/invalid login fields and toggles password visibility', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(unauthorizedResponse());

    renderApp(['/login']);
    await screen.findByRole('heading', { name: 'Welcome back' });

    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Email is required')).toBeInTheDocument();
    expect(screen.getByText('Password is required')).toBeInTheDocument();

    const passwordInput = screen.getByLabelText('Password');
    expect(passwordInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(passwordInput).toHaveAttribute('type', 'text');
  });

  it('logs in successfully and navigates to /dashboard showing real user info', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { user: SAMPLE_USER } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { projects: [] } }));

    const { router } = renderApp(['/login']);
    await screen.findByRole('heading', { name: 'Welcome back' });

    await user.type(screen.getByLabelText('Email address'), '  Ada@Example.COM ');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(screen.getByText('ada@example.com')).toBeInTheDocument();

    const loginCall = getRequestInfo(fetchSpy, 1);
    expect(loginCall.url).toContain('/auth/login');
    expect(loginCall.method).toBe('POST');
    expect(loginCall.credentials).toBe('include');
    expect(loginCall.body).toEqual({
      email: 'ada@example.com',
      password: 'ExampleStrongPassword!123',
    });
  });

  it('displays generic invalid credential error on 401 login failure', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(
        jsonResponse(
          {
            success: false,
            error: {
              code: 'INVALID_CREDENTIALS',
              message: 'Invalid email or password',
            },
          },
          401,
        ),
      );

    const { router } = renderApp(['/login']);
    await screen.findByRole('heading', { name: 'Welcome back' });

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'WrongPassword123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password.',
    );
    expect(router.state.location.pathname).toBe('/login');
  });

  it('prevents duplicate login submissions while request is in flight', async () => {
    const user = userEvent.setup();
    let resolveLogin;
    const loginPromise = new Promise((resolve) => {
      resolveLogin = resolve;
    });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockImplementationOnce(() => loginPromise);

    renderApp(['/login']);
    await screen.findByRole('heading', { name: 'Welcome back' });

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');

    const submitButton = screen.getByRole('button', { name: 'Sign in' });
    await user.click(submitButton);
    await user.click(submitButton);

    expect(fetchSpy).toHaveBeenCalledTimes(2); // 1 for /auth/me + 1 for /auth/login
    expect(screen.getByRole('button', { name: 'Signing in…' })).toBeDisabled();

    resolveLogin(jsonResponse({ success: true, data: { user: SAMPLE_USER } }));
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
  });

  it('validates registration password mismatch and UTF-8 72-byte limit', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(unauthorizedResponse());

    renderApp(['/register']);
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');

    const multibyteTooLong = 'é'.repeat(37); // 37 chars, 74 UTF-8 bytes
    await user.type(screen.getByLabelText('Password'), multibyteTooLong);
    await user.type(screen.getByLabelText('Confirm password'), 'different-password');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(
      await screen.findByText('Password must not exceed 72 UTF-8 bytes'),
    ).toBeInTheDocument();
    expect(screen.getByText('Passwords do not match')).toBeInTheDocument();
  });

  it('registers without sending confirmPassword and redirects to /login with email prefilled', async () => {
    const user = userEvent.setup();
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: SAMPLE_USER } }, 201),
      );

    const { router } = renderApp(['/register']);
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(screen.getByLabelText('Full name'), '  Ada Lovelace  ');
    await user.type(screen.getByLabelText('Email address'), '  Ada@Example.com ');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');
    await user.type(
      screen.getByLabelText('Confirm password'),
      'ExampleStrongPassword!123',
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.getByLabelText('Email address')).toHaveValue('ada@example.com');
    expect(screen.getByLabelText('Password')).toHaveValue('');

    const registerCall = getRequestInfo(fetchSpy, 1);
    expect(registerCall.url).toContain('/auth/register');
    expect(registerCall.method).toBe('POST');
    expect(registerCall.body).toEqual({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'ExampleStrongPassword!123',
    });
    expect(registerCall.body).not.toHaveProperty('confirmPassword');
  });

  it('shows duplicate email feedback on 409 EMAIL_ALREADY_EXISTS', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(
        jsonResponse(
          {
            success: false,
            error: {
              code: 'EMAIL_ALREADY_EXISTS',
              message: 'An account with this email already exists',
            },
          },
          409,
        ),
      );

    const { router } = renderApp(['/register']);
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');
    await user.type(
      screen.getByLabelText('Confirm password'),
      'ExampleStrongPassword!123',
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An account with this email already exists.',
    );
    expect(router.state.location.pathname).toBe('/register');
  });

  it('restores active session and redirects /login and /register to /dashboard', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      if (String(url).includes('/projects')) {
        return Promise.resolve(jsonResponse({ success: true, data: { projects: [] } }));
      }
      return Promise.resolve(
        jsonResponse({ success: true, data: { user: SAMPLE_USER } }),
      );
    });

    const loginVisit = renderApp(['/login']);
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(loginVisit.router.state.location.pathname).toBe('/dashboard');
    loginVisit.unmount();

    const registerVisit = renderApp(['/register']);
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();
    expect(registerVisit.router.state.location.pathname).toBe('/dashboard');
  });

  it('redirects unauthenticated /dashboard visit to /login and clears cached user queries', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['projects'], [{ id: 'p1', name: 'Private Project' }]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(unauthorizedResponse());

    const { router } = renderApp(['/dashboard'], queryClient);

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({ from: '/dashboard' });
    expect(queryClient.getQueryData(['projects'])).toBeUndefined();
  });

  it('logs out, clears protected query cache, and redirects to /login', async () => {
    const user = userEvent.setup();
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['projects'], [{ id: 'p1', name: 'Owned Project' }]);

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { user: SAMPLE_USER } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { projects: [] } }))
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { message: 'Logged out successfully' } }),
      );

    const { router } = renderApp(['/dashboard'], queryClient);
    expect(
      await screen.findByRole('heading', { name: 'Welcome, Ada Lovelace' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));

    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeVisible();
    expect(router.state.location.pathname).toBe('/login');
    expect(queryClient.getQueryData(['projects'])).toBeUndefined();

    const logoutCall = getRequestInfo(fetchSpy, 2);
    expect(logoutCall.url).toContain('/auth/logout');
    expect(logoutCall.method).toBe('POST');
    expect(logoutCall.credentials).toBe('include');
  });

  it('shows retryable error state on network failure during session check and recovers', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(
        jsonResponse({ success: true, data: { user: SAMPLE_USER } }),
      );

    const { router } = renderApp(['/dashboard']);

    expect(await screen.findByText('Unable to verify your session')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Welcome, Ada Lovelace' }),
      ).toBeInTheDocument();
    });
  });

  it('treats malformed successful /auth/me response as a session error instead of unauthenticated', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['projects'], [{ id: 'p1', name: 'Existing Project' }]);

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      jsonResponse({ success: true, data: {} }, 200),
    );

    const { router } = renderApp(['/dashboard'], queryClient);

    expect(await screen.findByText('Unable to verify your session')).toBeInTheDocument();
    expect(screen.getByText('INVALID_RESPONSE')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/dashboard');
    expect(queryClient.getQueryData(['projects'])).toEqual([
      { id: 'p1', name: 'Existing Project' },
    ]);
  });

  it('shows error and stays on /login when login returns malformed 200 response', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(jsonResponse({ success: true, data: { user: null } }, 200));

    const { router } = renderApp(['/login']);
    await screen.findByRole('heading', { name: 'Welcome back' });

    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Received an invalid authentication response from the server.',
    );
    expect(router.state.location.pathname).toBe('/login');
  });

  it('shows error and stays on /register when register returns malformed 201 response', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(unauthorizedResponse())
      .mockResolvedValueOnce(jsonResponse({ success: true, data: {} }, 201));

    const { router } = renderApp(['/register']);
    await screen.findByRole('heading', { name: 'Create your account' });

    await user.type(screen.getByLabelText('Full name'), 'Ada Lovelace');
    await user.type(screen.getByLabelText('Email address'), 'ada@example.com');
    await user.type(screen.getByLabelText('Password'), 'ExampleStrongPassword!123');
    await user.type(
      screen.getByLabelText('Confirm password'),
      'ExampleStrongPassword!123',
    );
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Received an invalid authentication response from the server.',
    );
    expect(router.state.location.pathname).toBe('/register');
  });
});
