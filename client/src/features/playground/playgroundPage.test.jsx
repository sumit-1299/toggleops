import { StrictMode } from 'react';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider, createMemoryRouter } from 'react-router-dom';
import { Toaster } from 'sonner';
import { ThemeProvider } from '../../app/ThemeProvider.jsx';
import { buildAppRoutes } from '../../app/router.jsx';
import { POLL_INTERVAL_MS } from './playgroundDefaults.js';
import { playgroundKeys } from './playgroundKeys.js';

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

const FULL_CONFIG = {
  flags: {
    dark_mode: true,
    new_checkout: true,
    maintenance_mode: true,
    upi_payments: false,
    fraud_detection: true,
  },
  settings: {
    welcome_message: 'Welcome to Staging Checkout',
    show_payment_banner: true,
    payment_timeout: 45,
    max_retry_attempts: 5,
  },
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

async function flushMicrotasks(ticks = 6) {
  await act(async () => {
    for (let i = 0; i < ticks; i += 1) {
      await vi.advanceTimersByTimeAsync(0);
      await Promise.resolve();
    }
  });
}

function renderApp(
  initialEntries,
  { queryClient = createTestQueryClient(), strictMode = false } = {},
) {
  const router = createMemoryRouter(buildAppRoutes(), { initialEntries });

  const tree = (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
        <Toaster />
      </QueryClientProvider>
    </ThemeProvider>
  );

  const utils = render(strictMode ? <StrictMode>{tree}</StrictMode> : tree);
  return { ...utils, router, queryClient };
}

function mockBackend({ user = USER_A, project = PROJECT_1, configHandler }) {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
    const target = String(url);
    if (target.endsWith('/auth/me')) {
      return Promise.resolve(jsonResponse({ success: true, data: { user } }));
    }
    if (target.includes(`/projects/${project.id}/config`)) {
      return configHandler(target, init);
    }
    if (target.endsWith(`/projects/${project.id}`)) {
      return Promise.resolve(jsonResponse({ success: true, data: { project } }));
    }
    return Promise.resolve(
      jsonResponse({ success: true, data: { projects: [project] } }),
    );
  });
}

describe('Consumer Playground page and resilience', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('fetches live config immediately, drives checkout preview keys independently, and updates inspector', async () => {
    mockBackend({
      configHandler: () =>
        Promise.resolve(jsonResponse({ success: true, data: FULL_CONFIG })),
    });

    renderApp([`/projects/${PROJECT_1.id}/playground?environment=staging`]);
    await flushMicrotasks();

    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );

    const preview = screen.getByRole('region', { name: 'Simulated application preview' });
    expect(preview).toHaveAttribute('data-preview-theme', 'dark');
    expect(preview).toHaveAttribute('data-checkout-layout', 'redesigned');
    expect(document.documentElement.dataset.theme).not.toBe('light');
    expect(within(preview).getByText('Welcome to Staging Checkout')).toBeInTheDocument();
    expect(
      within(preview).getByText('Checkout temporarily unavailable'),
    ).toBeInTheDocument();
    expect(within(preview).queryByText('UPI instant pay')).not.toBeInTheDocument();
    expect(
      within(preview).getByText(/Additional verification enabled/i),
    ).toBeInTheDocument();
    expect(within(preview).getByText(/Promotional banner enabled/i)).toBeInTheDocument();
    expect(within(preview).getByText('Timeout: 45s')).toBeInTheDocument();
    expect(within(preview).getByText('Retries: 5')).toBeInTheDocument();
    expect(
      within(preview).getByRole('button', { name: 'Checkout paused' }),
    ).toBeDisabled();

    expect(screen.getByTestId('inspector-flag-count')).toHaveTextContent('5 flags');
    expect(screen.getByTestId('inspector-setting-count')).toHaveTextContent('4 settings');
    expect(screen.getByTestId('config-inspector-json')).toHaveTextContent(
      '"welcome_message": "Welcome to Staging Checkout"',
    );
  });

  it('polls every 10s, supports manual refresh, pause/resume, and cleans up timers on unmount and StrictMode', async () => {
    let configCalls = 0;
    let message = 'Initial v1';

    mockBackend({
      configHandler: () => {
        configCalls += 1;
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { flags: { dark_mode: false }, settings: { welcome_message: message } },
          }),
        );
      },
    });

    const view = renderApp([`/projects/${PROJECT_1.id}/playground`], {
      strictMode: true,
    });
    await flushMicrotasks();
    const callsAfterMount = configCalls;
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Initial v1');

    // Exactly ONE poll tick fires after 10 seconds (no duplicate StrictMode timers)
    message = 'Polled v2';
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(configCalls).toBe(callsAfterMount + 1);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Polled v2');

    // Pause prevents polling
    fireEvent.click(screen.getByRole('button', { name: 'Pause polling' }));
    const callsWhilePaused = configCalls;
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS * 2);
    });
    await flushMicrotasks();
    expect(configCalls).toBe(callsWhilePaused);

    // Manual refresh still works while paused
    message = 'Manual v3';
    fireEvent.click(screen.getByRole('button', { name: 'Refresh configuration' }));
    await flushMicrotasks();
    expect(configCalls).toBe(callsWhilePaused + 1);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Manual v3');

    // Resume restarts polling
    fireEvent.click(screen.getByRole('button', { name: 'Resume polling' }));
    await flushMicrotasks();
    const callsAfterResume = configCalls;
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(configCalls).toBe(callsAfterResume + 1);

    // Unmount clears timer
    const callsBeforeUnmount = configCalls;
    view.unmount();
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS * 3);
    });
    await flushMicrotasks();
    expect(configCalls).toBe(callsBeforeUnmount);
  });

  it('falls back to CACHED on outage or malformed response, replaces with empty snapshot, and recovers to LIVE', async () => {
    let mode = 'full';

    mockBackend({
      configHandler: () => {
        if (mode === 'full') {
          return Promise.resolve(jsonResponse({ success: true, data: FULL_CONFIG }));
        }
        if (mode === 'error') {
          return Promise.reject(new TypeError('Failed to fetch'));
        }
        if (mode === 'malformed') {
          return Promise.resolve(
            jsonResponse({
              success: true,
              data: { flags: { bad: 'not-bool' }, settings: {} },
            }),
          );
        }
        return Promise.resolve(
          jsonResponse({ success: true, data: { flags: {}, settings: {} } }),
        );
      },
    });

    renderApp([`/projects/${PROJECT_1.id}/playground`]);
    await flushMicrotasks();
    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      'Welcome to Staging Checkout',
    );

    // Network failure -> CACHED, preserving snapshot
    mode = 'error';
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: CACHED').length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      'Welcome to Staging Checkout',
    );

    // Malformed 200 response -> stays CACHED with last-known-good snapshot
    mode = 'malformed';
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: CACHED').length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('inspector-flag-count')).toHaveTextContent('5 flags');

    // Recovery with valid empty snapshot -> LIVE, deleted keys disappear, defaults apply
    mode = 'empty';
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();
    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );
    expect(screen.getByText(/Connection recovered/i)).toBeInTheDocument();
    expect(screen.getByTestId('inspector-flag-count')).toHaveTextContent('0 flags');
    expect(screen.getByTestId('inspector-setting-count')).toHaveTextContent('0 settings');
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Welcome');
  });

  it('shows DEFAULTS when first request fails and preserves false, 0, and empty string when live', async () => {
    let fail = true;

    mockBackend({
      configHandler: () => {
        if (fail) {
          return Promise.resolve(
            jsonResponse(
              {
                success: false,
                error: { code: 'INTERNAL_SERVER_ERROR', message: 'Down' },
              },
              500,
            ),
          );
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: {
              flags: { dark_mode: false, maintenance_mode: false, upi_payments: false },
              settings: {
                welcome_message: '',
                payment_timeout: 0,
                max_retry_attempts: 0,
              },
            },
          }),
        );
      },
    });

    renderApp([`/projects/${PROJECT_1.id}/playground`]);
    await flushMicrotasks();

    expect(
      screen.getAllByLabelText('Configuration source: DEFAULTS').length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Welcome');

    const preview = screen.getByRole('region', { name: 'Simulated application preview' });
    expect(preview).toHaveAttribute('data-preview-theme', 'light');

    // Recover with falsy values
    fail = false;
    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flushMicrotasks();

    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      '(empty welcome_message)',
    );
    expect(within(preview).getByText('Timeout: 0s')).toBeInTheDocument();
    expect(within(preview).getByText('Retries: 0')).toBeInTheDocument();
    expect(within(preview).queryByText('UPI instant pay')).not.toBeInTheDocument();
  });

  it('simulates API outage, discards in-flight response, supports cold-start clear, and recovers immediately', async () => {
    let resolveInFlight;
    let first = true;

    mockBackend({
      configHandler: () => {
        if (first) {
          first = false;
          return Promise.resolve(jsonResponse({ success: true, data: FULL_CONFIG }));
        }
        return new Promise((resolve) => {
          resolveInFlight = resolve;
        });
      },
    });

    renderApp([`/projects/${PROJECT_1.id}/playground`]);
    await flushMicrotasks();
    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );

    // Start manual refresh that stays in-flight
    fireEvent.click(screen.getByRole('button', { name: 'Refresh configuration' }));
    await flushMicrotasks(2);

    // Turn on simulated outage BEFORE in-flight request finishes
    fireEvent.click(screen.getByRole('button', { name: 'Simulate API outage' }));
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: CACHED').length,
    ).toBeGreaterThan(0);

    // Resolve the stale in-flight request with different data — must be ignored!
    resolveInFlight?.(
      jsonResponse({
        success: true,
        data: { flags: {}, settings: { welcome_message: 'STALE OVERRIDE' } },
      }),
    );
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: CACHED').length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      'Welcome to Staging Checkout',
    );

    // Switch to uncached environment during outage -> DEFAULTS (never previous env)
    fireEvent.click(screen.getByRole('tab', { name: 'Production' }));
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: DEFAULTS').length,
    ).toBeGreaterThan(0);
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent('Welcome');

    // Switch back to development (cached), then clear snapshot to demo cold start -> DEFAULTS
    fireEvent.click(screen.getByRole('tab', { name: 'Development' }));
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: CACHED').length,
    ).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Clear cached snapshot' }));
    await flushMicrotasks();
    expect(
      screen.getAllByLabelText('Configuration source: DEFAULTS').length,
    ).toBeGreaterThan(0);

    // Stop simulation -> triggers recovery immediately
    first = true;
    fireEvent.click(screen.getByRole('button', { name: 'Stop outage simulation' }));
    await flushMicrotasks();
    expect(screen.getAllByLabelText('Configuration source: LIVE').length).toBeGreaterThan(
      0,
    );
  });

  it('isolates cache by user, ignores late responses on switch, and treats 403/404 as non-outage errors', async () => {
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(
      playgroundKeys.snapshot(USER_A.id, PROJECT_1.id, 'development'),
      { config: FULL_CONFIG, syncedAt: '2026-12-27T10:00:00.000Z' },
    );

    let resolveLateDev;
    mockBackend({
      user: USER_B,
      project: { ...PROJECT_1, ownerId: USER_B.id },
      configHandler: (url) => {
        if (url.includes('environment=development')) {
          return new Promise((resolve) => {
            resolveLateDev = resolve;
          });
        }
        return Promise.resolve(
          jsonResponse({
            success: true,
            data: { flags: {}, settings: { welcome_message: 'Staging User B' } },
          }),
        );
      },
    });

    renderApp([`/projects/${PROJECT_1.id}/playground?environment=development`], {
      queryClient,
    });
    await flushMicrotasks(2);

    // User B must never see User A's cached snapshot
    expect(screen.queryByText('Welcome to Staging Checkout')).not.toBeInTheDocument();

    // Switch to staging before development resolves
    fireEvent.click(screen.getByRole('tab', { name: 'Staging' }));
    await flushMicrotasks();
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      'Staging User B',
    );

    // Late dev response must not overwrite staging
    resolveLateDev?.(
      jsonResponse({
        success: true,
        data: { flags: {}, settings: { welcome_message: 'LATE DEV' } },
      }),
    );
    await flushMicrotasks();
    expect(screen.getByTestId('preview-welcome-message')).toHaveTextContent(
      'Staging User B',
    );

    // Navigate to a 403 project — no fallback to defaults or cached data
    vi.spyOn(globalThis, 'fetch').mockImplementation((url) => {
      const target = String(url);
      if (target.endsWith('/auth/me')) {
        return Promise.resolve(jsonResponse({ success: true, data: { user: USER_B } }));
      }
      if (target.includes('/config')) {
        return Promise.resolve(
          jsonResponse(
            { success: false, error: { code: 'FORBIDDEN', message: 'Denied' } },
            403,
          ),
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

    fireEvent.click(screen.getByRole('tab', { name: 'Production' }));
    await flushMicrotasks();
    expect(screen.getByText('Access denied')).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: 'Simulated application preview' }),
    ).not.toBeInTheDocument();
  });

  it('copies JSON from ConfigInspector and navigates from sidebar preserving environment', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    mockBackend({
      configHandler: () =>
        Promise.resolve(
          jsonResponse({
            success: true,
            data: { flags: { dark_mode: true }, settings: { welcome_message: 'Hi' } },
          }),
        ),
    });

    const { router } = renderApp([
      `/projects/${PROJECT_1.id}/playground?environment=staging`,
    ]);
    await flushMicrotasks();

    fireEvent.click(screen.getByRole('button', { name: 'Copy configuration JSON' }));
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(JSON.parse(writeText.mock.calls[0][0])).toEqual({
      flags: { dark_mode: true },
      settings: { welcome_message: 'Hi' },
    });
    expect(
      screen.getByRole('button', { name: 'Configuration JSON copied' }),
    ).toBeInTheDocument();

    // Sidebar link exists and preserves environment param
    const playgroundLink = screen.getByRole('link', { name: 'Consumer Playground' });
    expect(playgroundLink).toHaveAttribute(
      'href',
      `/projects/${PROJECT_1.id}/playground?environment=staging`,
    );
    expect(router.state.location.pathname).toBe(`/projects/${PROJECT_1.id}/playground`);
    expect(screen.queryByText('Coming soon')).not.toBeInTheDocument();
  });
});
