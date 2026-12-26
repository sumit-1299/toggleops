import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useCurrentUser } from '../useAuth.js';
import { getSafeReturnTo } from '../authUtils.js';
import { SessionLoading } from './SessionLoading.jsx';

export function PublicOnlyRoute({ children }) {
  const location = useLocation();
  const { isPending, isAuthenticated } = useCurrentUser();

  if (isPending) {
    return <SessionLoading />;
  }

  if (isAuthenticated) {
    const destination = getSafeReturnTo(location.state?.from, '/dashboard');
    return <Navigate to={destination} replace />;
  }

  return children ?? <Outlet />;
}
