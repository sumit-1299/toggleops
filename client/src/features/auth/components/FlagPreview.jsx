import { useState } from 'react';
import { EnvironmentBadge, ToggleSwitch } from '../../../components/ui/index.js';
import { cn } from '../../../lib/utils.js';

const ENVIRONMENTS = ['development', 'staging', 'production'];

const INITIAL_SAMPLE_FLAGS = [
  {
    key: 'dark_mode',
    description: 'Interface theme override for active sessions',
    values: { development: true, staging: true, production: false },
  },
  {
    key: 'maintenance_mode',
    description: 'Displays a read-only banner across views',
    values: { development: false, staging: false, production: false },
  },
  {
    key: 'new_checkout',
    description: 'Enables the redesigned checkout workflow',
    values: { development: true, staging: true, production: false },
  },
];

export function FlagPreview() {
  const [environment, setEnvironment] = useState('staging');
  const [flags, setFlags] = useState(INITIAL_SAMPLE_FLAGS);

  const toggleFlag = (key) => {
    setFlags((current) =>
      current.map((flag) =>
        flag.key === key
          ? {
              ...flag,
              values: {
                ...flag.values,
                [environment]: !flag.values[environment],
              },
            }
          : flag,
      ),
    );
  };

  return (
    <div
      aria-label="Interactive example feature flag preview"
      className="w-full rounded-lg border border-border bg-surface shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3 sm:px-5">
        <span className="font-mono text-xs font-medium text-text">sample-app</span>

        <div
          role="tablist"
          aria-label="Select example environment"
          className="inline-flex items-center gap-1 rounded-md border border-border bg-bg-secondary p-0.5"
        >
          {ENVIRONMENTS.map((env) => {
            const active = environment === env;
            return (
              <button
                key={env}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setEnvironment(env)}
                className={cn(
                  'rounded px-2.5 py-1 font-mono text-[11px] font-medium capitalize transition-colors',
                  'focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-focus-ring',
                  active
                    ? 'bg-surface text-text shadow-xs'
                    : 'text-text-secondary hover:text-text',
                )}
              >
                {env === 'development' ? 'dev' : env === 'production' ? 'prod' : env}
              </button>
            );
          })}
        </div>
      </div>

      <div className="divide-y divide-border">
        {flags.map((flag) => {
          const checked = flag.values[environment];
          return (
            <div
              key={flag.key}
              className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-5"
            >
              <div className="min-w-0 space-y-0.5">
                <code className="block truncate font-mono text-[13px] font-medium text-text">
                  {flag.key}
                </code>
                <p className="truncate text-[13px] text-text-secondary">
                  {flag.description}
                </p>
              </div>
              <ToggleSwitch
                size="sm"
                checked={checked}
                onCheckedChange={() => toggleFlag(flag.key)}
                aria-label={`Toggle example flag ${flag.key} in ${environment}`}
                onLabel="On"
                offLabel="Off"
              />
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-bg-secondary/60 px-4 py-2.5 sm:px-5">
        <EnvironmentBadge environment={environment} />
        <span className="text-xs text-text-secondary">Interactive example</span>
      </div>
    </div>
  );
}
