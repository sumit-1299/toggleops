import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useCurrentUser } from '../useAuth.js';
import { SessionLoading } from './SessionLoading.jsx';
import { SessionErrorState } from './SessionErrorState.jsx';

export function ProtectedRoute({ children }) {
  const location = useLocation();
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

  if (!isAuthenticated) {
    const from = `${location.pathname}${location.search}${location.hash}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return children ?? <Outlet />;
}
