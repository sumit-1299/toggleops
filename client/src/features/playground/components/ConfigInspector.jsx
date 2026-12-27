import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { toast } from 'sonner';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EnvironmentBadge,
} from '../../../components/ui/index.js';
import { countOwnKeys, formatConfigJson } from '../playgroundUtils.js';
import { SourceStatusBadge } from './SourceStatusBadge.jsx';

export function ConfigInspector({ config, environment, source, isFallback = false }) {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const flagCount = countOwnKeys(config?.flags);
  const settingCount = countOwnKeys(config?.settings);
  const jsonText = formatConfigJson(config);

  const handleCopy = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard unavailable');
      }
      await navigator.clipboard.writeText(jsonText);
      setCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setCopied(false);
      }, 2000);
    } catch {
      toast.error('Unable to copy configuration JSON');
    }
  };

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex-row flex-wrap items-start justify-between gap-3 pb-3">
        <div className="space-y-1">
          <CardTitle>Configuration inspector</CardTitle>
          <p className="text-xs text-text-secondary">
            Effective runtime payload for the selected environment.
          </p>
        </div>

        <Button
          size="sm"
          variant="secondary"
          onClick={handleCopy}
          aria-label={copied ? 'Configuration JSON copied' : 'Copy configuration JSON'}
        >
          {copied ? (
            <Check className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>{copied ? 'Copied' : 'Copy JSON'}</span>
        </Button>
      </CardHeader>

      <div className="flex flex-wrap items-center gap-2 border-t border-b border-border bg-bg-secondary/60 px-4 py-2.5 text-xs sm:px-5">
        <EnvironmentBadge environment={environment} compact />
        <SourceStatusBadge source={source} />
        <span
          className="font-mono text-[11px] text-text-secondary tabular-nums"
          data-testid="inspector-flag-count"
        >
          {flagCount} {flagCount === 1 ? 'flag' : 'flags'}
        </span>
        <span aria-hidden="true" className="text-text-muted">
          &middot;
        </span>
        <span
          className="font-mono text-[11px] text-text-secondary tabular-nums"
          data-testid="inspector-setting-count"
        >
          {settingCount} {settingCount === 1 ? 'setting' : 'settings'}
        </span>
      </div>

      {isFallback && (
        <div
          role="note"
          className="border-b border-warning-border/70 bg-warning-subtle/50 px-4 py-2 text-xs text-warning-text sm:px-5"
        >
          {source === 'cached'
            ? 'Showing cached fallback snapshot — not the latest live API response.'
            : 'Showing safe application defaults — no live or cached server snapshot is available.'}
        </div>
      )}

      <CardContent className="p-0">
        <pre
          data-testid="config-inspector-json"
          className="max-h-[28rem] overflow-auto bg-bg-secondary/40 p-4 font-mono text-[12px] leading-relaxed break-all whitespace-pre-wrap text-text sm:p-5"
        >
          <code>{jsonText}</code>
        </pre>
      </CardContent>
    </Card>
  );
}
