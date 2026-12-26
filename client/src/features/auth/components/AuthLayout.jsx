import { Logo } from '../../../components/layout/Logo.jsx';
import { ThemeToggle } from '../../../components/ui/index.js';
import { FlagPreview } from './FlagPreview.jsx';

export function AuthLayout({ children }) {
  return (
    <div className="grid min-h-screen overflow-x-hidden bg-bg text-text lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border bg-bg-secondary px-8 py-7 lg:flex xl:px-12">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-55"
          style={{
            backgroundImage:
              'radial-gradient(var(--to-border-strong) 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />

        <div className="relative z-10 mx-auto w-full max-w-[560px]">
          <Logo markSize={30} wordmarkClassName="text-[17px]" />
        </div>

        <div className="relative z-10 mx-auto my-auto w-full max-w-[560px] py-8">
          <h1 className="text-3xl font-semibold tracking-tight text-text xl:text-[36px] xl:leading-[1.15]">
            Ship changes with confidence.
          </h1>
          <p className="mt-3 max-w-[52ch] text-sm leading-relaxed text-text-secondary xl:text-[15px]">
            Manage feature flags and typed runtime configuration independently across
            development, staging, and production without redeploying your application.
          </p>

          <div className="mt-8 w-full">
            <FlagPreview />
          </div>
        </div>

        <div
          className="relative z-10 mx-auto h-4 w-full max-w-[560px]"
          aria-hidden="true"
        />
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header className="flex h-16 items-center justify-between px-5 sm:px-8 lg:justify-end">
          <div className="lg:hidden">
            <Logo markSize={28} wordmarkClassName="text-base" />
          </div>
          <ThemeToggle />
        </header>

        <main className="flex flex-1 items-center justify-center px-5 pt-2 pb-10 sm:px-8">
          <div className="w-full max-w-[420px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
