import { LoadingSpinner } from '../ui/LoadingSpinner.jsx';

export function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-bg">
      <LoadingSpinner size="md" label="Loading page…" showLabel />
    </div>
  );
}
