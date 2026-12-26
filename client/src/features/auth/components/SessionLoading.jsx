import { LogoMark } from '../../../components/layout/Logo.jsx';
import { LoadingSpinner } from '../../../components/ui/index.js';

export function SessionLoading({ label = 'Checking session…' }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-bg px-4 text-text">
      <LogoMark size={32} />
      <LoadingSpinner size="md" label={label} showLabel />
    </div>
  );
}
