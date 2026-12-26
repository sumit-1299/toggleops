import { cn } from '../../lib/utils.js';
import { Badge } from './Badge.jsx';

const ENVIRONMENT_CONFIG = {
  development: {
    label: 'Development',
    variant: 'info',
    dotClass: 'bg-current',
  },
  staging: {
    label: 'Staging',
    variant: 'warning',
    dotClass: 'bg-current',
  },
  production: {
    label: 'Production',
    variant: 'danger',
    dotClass: 'bg-current',
  },
};

export function EnvironmentBadge({ environment, compact = false, className, ...props }) {
  const normalized = typeof environment === 'string' ? environment.toLowerCase() : '';
  const config = ENVIRONMENT_CONFIG[normalized] ?? {
    label: environment || 'Unknown',
    variant: 'neutral',
    dotClass: 'bg-current',
  };

  const displayLabel = compact && normalized === 'development' ? 'Dev' : config.label;

  return (
    <Badge
      variant={config.variant}
      data-environment={normalized || 'unknown'}
      className={cn('font-mono text-[11px] tracking-wide uppercase', className)}
      {...props}
    >
      <span
        className={cn('h-1.5 w-1.5 rounded-full', config.dotClass)}
        aria-hidden="true"
      />
      {displayLabel}
    </Badge>
  );
}
