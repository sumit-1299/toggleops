import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Flag, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Logo } from '../components/layout/Logo.jsx';
import { useTheme } from '../hooks/useTheme.js';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  EnvironmentBadge,
  ErrorState,
  Input,
  LoadingSpinner,
  PasswordInput,
  Skeleton,
  Textarea,
  ThemeToggle,
  ToggleSwitch,
} from '../components/ui/index.js';

const SAMPLE_FLAGS = [
  {
    key: 'new_checkout_flow',
    description: 'Routes eligible demo sessions to the updated checkout layout.',
    environment: 'staging',
    initial: true,
  },
  {
    key: 'maintenance_mode',
    description: 'Displays a read-only banner across consumer playground views.',
    environment: 'production',
    initial: false,
  },
  {
    key: 'verbose_diagnostics',
    description: 'Shows timing metadata during local feature verification.',
    environment: 'development',
    initial: true,
  },
];

function Section({ title, description, children }) {
  return (
    <section className="space-y-4">
      <div className="border-b border-border pb-2.5">
        <h2 className="text-base font-semibold tracking-tight text-text">{title}</h2>
        {description && (
          <p className="mt-0.5 text-sm text-text-secondary">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}

export function DevUiPreviewPage() {
  const { theme } = useTheme();
  const [flagStates, setFlagStates] = useState(() =>
    Object.fromEntries(SAMPLE_FLAGS.map((flag) => [flag.key, flag.initial])),
  );
  const [retrying, setRetrying] = useState(false);

  const handleRetryDemo = () => {
    setRetrying(true);
    setTimeout(() => {
      setRetrying(false);
      toast.success('Retry simulated', {
        description: 'This preview uses fictional data with no backend requests.',
      });
    }, 600);
  };

  return (
    <div className="min-h-screen bg-bg text-text">
      <header className="sticky top-0 z-10 border-b border-border bg-bg-secondary/95 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex h-8 items-center gap-1.5 rounded-md px-2 text-xs font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Home
            </Link>
            <span className="h-4 w-px bg-border" aria-hidden="true" />
            <Logo markSize={22} />
            <Badge
              variant="warning"
              className="hidden font-mono text-[11px] sm:inline-flex"
            >
              DEV ONLY
            </Badge>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="hidden font-mono text-xs text-text-secondary sm:inline">
              theme: {theme}
            </span>
            <ThemeToggle showLabel />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="accent" className="font-mono text-[11px] uppercase">
              /dev/ui
            </Badge>
            <span className="text-xs text-text-muted">
              Excluded from production builds
            </span>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-text sm:text-3xl">
            ToggleOps Design System Preview
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-text-secondary">
            Interactive reference for reusable primitives, typography, environment
            indicators, and feedback states across both dark and light themes. All values
            shown here are fictional placeholders.
          </p>
        </div>

        <Section
          title="Typography & surfaces"
          description="Inter for interface copy and JetBrains Mono for keys, codes, and technical values."
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Background', token: '--to-bg', swatch: 'bg-bg' },
              {
                label: 'Secondary',
                token: '--to-bg-secondary',
                swatch: 'bg-bg-secondary',
              },
              { label: 'Surface', token: '--to-surface', swatch: 'bg-surface' },
              { label: 'Primary Accent', token: '--to-accent', swatch: 'bg-accent' },
            ].map((item) => (
              <Card key={item.token}>
                <CardContent className="flex items-center gap-3 p-4">
                  <div
                    className={`h-10 w-10 shrink-0 rounded-md border border-border-strong ${item.swatch}`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text">{item.label}</p>
                    <p className="truncate font-mono text-xs text-text-secondary">
                      {item.token}
                    </p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </Section>

        <Section
          title="Buttons"
          description="Primary, secondary, outline, ghost, danger, loading, and disabled states."
        >
          <Card>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="primary"
                  onClick={() => toast.success('Demo change saved (local preview)')}
                >
                  Save changes
                </Button>
                <Button variant="secondary">Cancel</Button>
                <Button variant="outline">View history</Button>
                <Button variant="ghost">Dismiss</Button>
                <Button
                  variant="danger"
                  onClick={() =>
                    toast.error('Destructive action blocked in preview', {
                      description: 'No real setting was deleted.',
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                  Delete key
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2.5 border-t border-border pt-4">
                <Button size="sm" variant="secondary">
                  Small
                </Button>
                <Button size="md" variant="secondary">
                  Medium
                </Button>
                <Button size="lg" variant="secondary">
                  Large
                </Button>
                <Button variant="primary" loading>
                  Saving…
                </Button>
                <Button variant="secondary" disabled>
                  Disabled
                </Button>
                <Button size="icon" variant="secondary" aria-label="Refresh preview">
                  <RotateCw className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section
          title="Badges & environments"
          description="Semantic badges and dedicated environment indicators."
        >
          <Card>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <EnvironmentBadge environment="development" />
                <EnvironmentBadge environment="staging" />
                <EnvironmentBadge environment="production" />
                <EnvironmentBadge environment="development" compact />
              </div>
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
                <Badge variant="neutral">boolean</Badge>
                <Badge variant="accent">Live</Badge>
                <Badge variant="warning">Cached</Badge>
                <Badge variant="info">Defaults</Badge>
                <Badge variant="danger">Confirmation required</Badge>
              </div>
            </CardContent>
          </Card>
        </Section>

        <Section
          title="Toggle switches"
          description="Keyboard-accessible switches with explicit state text and environment context."
        >
          <Card>
            <div className="divide-y divide-border">
              {SAMPLE_FLAGS.map((flag) => (
                <div
                  key={flag.key}
                  className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="font-mono text-sm font-medium text-text">
                        {flag.key}
                      </code>
                      <EnvironmentBadge environment={flag.environment} />
                    </div>
                    <p className="text-sm text-text-secondary">{flag.description}</p>
                  </div>
                  <ToggleSwitch
                    checked={flagStates[flag.key]}
                    onCheckedChange={(checked) =>
                      setFlagStates((prev) => ({ ...prev, [flag.key]: checked }))
                    }
                    aria-label={`Toggle ${flag.key} in ${flag.environment}`}
                    onLabel="Enabled"
                    offLabel="Disabled"
                  />
                </div>
              ))}
              <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <code className="font-mono text-sm font-medium text-text-secondary">
                    locked_experiment
                  </code>
                  <p className="text-sm text-text-secondary">
                    Disabled state shown while a mutation is pending or read-only.
                  </p>
                </div>
                <ToggleSwitch
                  checked={false}
                  disabled
                  size="sm"
                  aria-label="Toggle locked_experiment"
                  onLabel="Enabled"
                  offLabel="Disabled"
                />
              </div>
            </div>
          </Card>
        </Section>

        <Section
          title="Form controls"
          description="Native semantic inputs with accessible labels, hints, errors, and password visibility toggle."
        >
          <Card>
            <CardHeader>
              <CardTitle>Sample configuration form</CardTitle>
              <CardDescription>
                Fictional preview only. No data is validated against or submitted to the
                API.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-5 sm:grid-cols-2">
              <Input
                label="Setting key"
                mono
                required
                defaultValue="welcome_message"
                hint="Lowercase letters, numbers, and underscores only."
              />
              <Input
                label="Invalid key example"
                mono
                defaultValue="Welcome-Message"
                error="Key must match ^[a-z][a-z0-9_]{0,63}$."
              />
              <PasswordInput
                label="Sample passphrase"
                defaultValue="demo-preview-value"
                hint="Toggle visibility using the eye icon button."
              />
              <Input
                label="Disabled input"
                defaultValue="Immutable after creation"
                disabled
              />
              <div className="sm:col-span-2">
                <Textarea
                  label="Description"
                  defaultValue="Displayed on the consumer playground home banner."
                  hint="Maximum 500 characters."
                />
              </div>
            </CardContent>
            <CardFooter>
              <Button variant="secondary">Reset</Button>
              <Button
                variant="primary"
                onClick={() => toast.info('Notifications ready via Sonner')}
              >
                Trigger toast
              </Button>
            </CardFooter>
          </Card>
        </Section>

        <Section
          title="Feedback & loading states"
          description="Spinners, skeletons, empty states, and structured API error states."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Loading indicators</CardTitle>
                <CardDescription>
                  Spinner sizes and placeholder skeletons.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="flex flex-wrap items-center gap-6">
                  <LoadingSpinner size="sm" label="Small spinner" showLabel />
                  <LoadingSpinner size="md" label="Loading flags…" showLabel />
                  <LoadingSpinner size="lg" label="Large spinner" />
                </div>
                <div className="space-y-2.5 border-t border-border pt-4">
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-9 w-full" />
                  <Skeleton className="h-9 w-5/6" />
                </div>
              </CardContent>
            </Card>

            <EmptyState
              icon={Flag}
              title="No feature flags yet"
              description="Create your first flag to start toggling features independently across environments."
              action={
                <Button size="sm" variant="primary">
                  Create feature flag
                </Button>
              }
            />
          </div>

          <ErrorState
            title="Unable to load settings"
            message="The API server did not respond in time. Retry or inspect your local server status."
            code="TIMEOUT"
            onRetry={handleRetryDemo}
            retrying={retrying}
          />
        </Section>
      </main>
    </div>
  );
}
