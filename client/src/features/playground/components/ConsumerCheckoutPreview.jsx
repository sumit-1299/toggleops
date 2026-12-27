import {
  Clock,
  CreditCard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Wrench,
} from 'lucide-react';
import { resolveCheckoutPreviewValues } from '../playgroundFallback.js';
import { cn } from '../../../lib/utils.js';

function OriginChip({ origin, darkMode }) {
  return (
    <span
      className={cn(
        'rounded border px-1 py-0.5 font-mono text-[9px] font-medium uppercase',
        origin === 'config'
          ? darkMode
            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
            : 'border-emerald-300 bg-emerald-50 text-emerald-800'
          : darkMode
            ? 'border-zinc-700 bg-zinc-800 text-zinc-400'
            : 'border-zinc-300 bg-zinc-100 text-zinc-600',
      )}
    >
      {origin === 'config' ? 'config' : 'default'}
    </span>
  );
}

export function ConsumerCheckoutPreview({ config, source }) {
  const { entries, configuredCount, defaultCount } = resolveCheckoutPreviewValues(
    config,
    source,
  );

  const darkMode = entries.dark_mode.value;
  const newCheckout = entries.new_checkout.value;
  const maintenanceMode = entries.maintenance_mode.value;
  const upiPayments = entries.upi_payments.value;
  const fraudDetection = entries.fraud_detection.value;
  const welcomeMessage = entries.welcome_message.value;
  const showPaymentBanner = entries.show_payment_banner.value;
  const paymentTimeout = entries.payment_timeout.value;
  const maxRetryAttempts = entries.max_retry_attempts.value;

  const surfaceClasses = darkMode
    ? 'border-zinc-800 bg-zinc-950 text-zinc-100'
    : 'border-zinc-200 bg-white text-zinc-900';
  const subSurfaceClasses = darkMode
    ? 'border-zinc-800 bg-zinc-900/90'
    : 'border-zinc-200 bg-zinc-50';
  const mutedTextClasses = darkMode ? 'text-zinc-400' : 'text-zinc-500';
  const inputClasses = darkMode
    ? 'border-zinc-700 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500'
    : 'border-zinc-300 bg-white text-zinc-900 placeholder:text-zinc-400';

  const orderSummary = (
    <div className={cn('space-y-3 rounded-lg border p-4', subSurfaceClasses)}>
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold tracking-wide uppercase">Order summary</p>
        <span className={cn('font-mono text-[11px]', mutedTextClasses)}>DEMO-1042</span>
      </div>

      <div className="space-y-2 border-t border-b border-current/10 py-2.5 text-xs">
        <div className="flex justify-between gap-2">
          <span className={mutedTextClasses}>Pro Workspace Plan</span>
          <span className="font-mono tabular-nums">$29.00</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className={mutedTextClasses}>Tax (demo)</span>
          <span className="font-mono tabular-nums">$0.00</span>
        </div>
      </div>

      <div className="flex items-center justify-between text-sm font-semibold">
        <span>Total</span>
        <span className="font-mono tabular-nums">$29.00</span>
      </div>

      <div className="flex flex-wrap gap-2 pt-1 text-[11px]">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono',
            darkMode
              ? 'border-zinc-700 bg-zinc-950 text-zinc-300'
              : 'border-zinc-200 bg-white text-zinc-700',
          )}
        >
          <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
          Timeout: {paymentTimeout}s
        </span>
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono',
            darkMode
              ? 'border-zinc-700 bg-zinc-950 text-zinc-300'
              : 'border-zinc-200 bg-white text-zinc-700',
          )}
        >
          <RefreshCw className="h-3 w-3 shrink-0" aria-hidden="true" />
          Retries: {maxRetryAttempts}
        </span>
      </div>
    </div>
  );

  const paymentForm = (
    <div className="space-y-3">
      {fraudDetection && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-2 rounded-md border px-3 py-2 text-xs',
            darkMode
              ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
              : 'border-amber-300 bg-amber-50 text-amber-900',
          )}
        >
          <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Additional verification enabled by{' '}
            <code className="font-mono text-[11px]">fraud_detection</code>. A 3DS check
            will run before payment confirmation.
          </span>
        </div>
      )}

      <div className="space-y-2">
        <p className={cn('text-xs font-medium', mutedTextClasses)}>Payment method</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div
            className={cn(
              'flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs font-medium',
              darkMode
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                : 'border-emerald-500/50 bg-emerald-50 text-emerald-900',
            )}
          >
            <CreditCard className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Card payment</span>
          </div>

          {upiPayments && (
            <div
              className={cn(
                'flex items-center gap-2 rounded-md border px-3 py-2.5 text-xs font-medium',
                subSurfaceClasses,
              )}
            >
              <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>UPI instant pay</span>
            </div>
          )}
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="playground-preview-email"
          className={cn('block text-xs font-medium', mutedTextClasses)}
        >
          Receipt email (demo)
        </label>
        <input
          id="playground-preview-email"
          type="email"
          disabled={maintenanceMode}
          placeholder="buyer@example.com"
          readOnly
          value=""
          className={cn(
            'h-9 w-full rounded-md border px-3 text-xs outline-none disabled:cursor-not-allowed disabled:opacity-50',
            inputClasses,
          )}
        />
      </div>

      <button
        type="button"
        disabled={maintenanceMode}
        className={cn(
          'inline-flex h-9 w-full items-center justify-center gap-2 rounded-md px-4 text-xs font-semibold transition-colors',
          'disabled:cursor-not-allowed disabled:opacity-50',
          darkMode
            ? 'bg-emerald-500 text-zinc-950 hover:bg-emerald-400'
            : 'bg-zinc-900 text-white hover:bg-zinc-800',
        )}
      >
        <Lock className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{maintenanceMode ? 'Checkout paused' : 'Complete simulated checkout'}</span>
      </button>
    </div>
  );

  return (
    <section
      aria-label="Simulated application preview"
      data-preview-theme={darkMode ? 'dark' : 'light'}
      data-checkout-layout={newCheckout ? 'redesigned' : 'standard'}
      className={cn(
        'overflow-hidden rounded-xl border transition-colors',
        surfaceClasses,
      )}
    >
      <div
        className={cn(
          'flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-[11px]',
          darkMode
            ? 'border-zinc-800 bg-zinc-900 text-zinc-300'
            : 'border-zinc-200 bg-zinc-100 text-zinc-600',
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono font-semibold tracking-wide uppercase">
            Simulated application preview
          </span>
          <span className={mutedTextClasses}>No real payments</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
          <span className="rounded border border-current/15 px-1.5 py-0.5">
            {darkMode ? 'dark theme' : 'light theme'}
          </span>
          <span className="rounded border border-current/15 px-1.5 py-0.5">
            {newCheckout ? 'redesigned layout' : 'standard layout'}
          </span>
        </div>
      </div>

      {showPaymentBanner && (
        <div
          role="region"
          aria-label="Promotional banner"
          className={cn(
            'flex items-center justify-center gap-2 border-b px-4 py-2 text-xs font-medium',
            darkMode
              ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
              : 'border-emerald-200 bg-emerald-50 text-emerald-900',
          )}
        >
          <Tag className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Promotional banner enabled via show_payment_banner.</span>
        </div>
      )}

      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold tracking-tight break-words">Checkout</h2>
            <p
              className={cn(
                'min-h-[1.25rem] text-sm break-words whitespace-pre-wrap',
                mutedTextClasses,
              )}
              data-testid="preview-welcome-message"
            >
              {welcomeMessage === '' ? (
                <span className="font-mono text-xs italic opacity-75">
                  (empty welcome_message)
                </span>
              ) : (
                welcomeMessage
              )}
            </p>
          </div>

          {newCheckout && (
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
                darkMode
                  ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                  : 'border-sky-200 bg-sky-50 text-sky-800',
              )}
            >
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              New checkout
            </span>
          )}
        </div>

        {maintenanceMode && (
          <div
            role="alert"
            className={cn(
              'flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs',
              darkMode
                ? 'border-red-500/35 bg-red-500/10 text-red-300'
                : 'border-red-200 bg-red-50 text-red-900',
            )}
          >
            <Wrench className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="space-y-0.5">
              <p className="font-semibold">Checkout temporarily unavailable</p>
              <p className="opacity-90">
                Maintenance mode is enabled. Checkout interactions are disabled in this
                preview.
              </p>
            </div>
          </div>
        )}

        {newCheckout ? (
          <div className="grid gap-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
            {paymentForm}
            {orderSummary}
          </div>
        ) : (
          <div className="space-y-4">
            {orderSummary}
            {paymentForm}
          </div>
        )}

        <div
          className={cn(
            'space-y-2 border-t pt-3',
            darkMode ? 'border-zinc-800' : 'border-zinc-200',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className={cn('font-mono uppercase', mutedTextClasses)}>
              Active preview keys
            </span>
            <span className={cn('font-mono', mutedTextClasses)}>
              {configuredCount} from config &middot; {defaultCount} default
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {Object.entries(entries).map(([key, entry]) => (
              <span
                key={key}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-[10px]',
                  darkMode
                    ? 'border-zinc-800 bg-zinc-900 text-zinc-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-700',
                )}
              >
                <span>{key}</span>
                <OriginChip origin={entry.origin} darkMode={darkMode} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
