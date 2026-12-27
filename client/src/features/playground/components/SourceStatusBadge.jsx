import { AlertTriangle, Database, Loader2, Radio, ShieldAlert } from 'lucide-react';
import { Badge } from '../../../components/ui/index.js';

const SOURCE_CONFIG = {
  live: {
    label: 'LIVE',
    variant: 'accent',
    icon: Radio,
    description: 'Serving latest validated snapshot from the API',
  },
  cached: {
    label: 'CACHED',
    variant: 'warning',
    icon: Database,
    description: 'API unavailable — serving last valid cached snapshot',
  },
  defaults: {
    label: 'DEFAULTS',
    variant: 'info',
    icon: AlertTriangle,
    description: 'API unavailable and no cache — serving safe defaults',
  },
  loading: {
    label: 'SYNCING',
    variant: 'neutral',
    icon: Loader2,
    description: 'Fetching initial configuration snapshot',
    spin: true,
  },
  error: {
    label: 'ERROR',
    variant: 'danger',
    icon: ShieldAlert,
    description: 'Configuration access denied or unavailable',
  },
};

export function SourceStatusBadge({ source, className }) {
  const config = SOURCE_CONFIG[source] ?? SOURCE_CONFIG.loading;
  const Icon = config.icon;

  return (
    <Badge
      variant={config.variant}
      title={config.description}
      aria-label={`Configuration source: ${config.label}`}
      className={`font-mono text-[11px] font-semibold tracking-wide uppercase ${className ?? ''}`}
    >
      <Icon
        className={`h-3 w-3 shrink-0${config.spin ? ' animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{config.label}</span>
    </Badge>
  );
}
