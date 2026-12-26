import { Navigate } from 'react-router-dom';
import { useCurrentUser } from '../useAuth.js';
import { SessionLoading } from './SessionLoading.jsx';
import { SessionErrorState } from './SessionErrorState.jsx';

export function RootRedirect() {
  const { isPending, isAuthenticated, isSessionError, error, refetch, isFetching } =
    useCurrentUser();

  if (isPending) {
    return <SessionLoading />;
  }

  if (isSessionError) {
    return (
      <SessionErrorState
        error={error}
        onRetry={() => refetch()}
        isFetching={isFetching}
      />
    );
  }

  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}
