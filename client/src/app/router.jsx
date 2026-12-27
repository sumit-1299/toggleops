import { Suspense, lazy } from 'react';
import { createBrowserRouter } from 'react-router-dom';
import { LoginPage } from '../pages/LoginPage.jsx';
import { RegisterPage } from '../pages/RegisterPage.jsx';
import { DashboardPage } from '../pages/DashboardPage.jsx';
import { ProjectOverviewPage } from '../pages/ProjectOverviewPage.jsx';
import { FeatureFlagsPage } from '../pages/FeatureFlagsPage.jsx';
import { ConfigurationsPage } from '../pages/ConfigurationsPage.jsx';
import { HistoryPage } from '../pages/HistoryPage.jsx';
import { PlaygroundPage } from '../pages/PlaygroundPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { RouteFallback } from '../components/layout/RouteFallback.jsx';
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute.jsx';
import { PublicOnlyRoute } from '../features/auth/components/PublicOnlyRoute.jsx';
import { RootRedirect } from '../features/auth/components/RootRedirect.jsx';

export function buildAppRoutes() {
  const routes = [
    {
      path: '/',
      element: <RootRedirect />,
    },
    {
      element: <PublicOnlyRoute />,
      children: [
        {
          path: '/login',
          element: <LoginPage />,
        },
        {
          path: '/register',
          element: <RegisterPage />,
        },
      ],
    },
    {
      element: <ProtectedRoute />,
      children: [
        {
          path: '/dashboard',
          element: <DashboardPage />,
        },
        {
          path: '/projects/:projectId/overview',
          element: <ProjectOverviewPage />,
        },
        {
          path: '/projects/:projectId/flags',
          element: <FeatureFlagsPage />,
        },
        {
          path: '/projects/:projectId/configurations',
          element: <ConfigurationsPage />,
        },
        {
          path: '/projects/:projectId/history',
          element: <HistoryPage />,
        },
        {
          path: '/projects/:projectId/playground',
          element: <PlaygroundPage />,
        },
      ],
    },
  ];

  if (import.meta.env.DEV) {
    const DevUiPreviewPage = lazy(() =>
      import('../pages/DevUiPreviewPage.jsx').then((module) => ({
        default: module.DevUiPreviewPage,
      })),
    );

    routes.push({
      path: '/dev/ui',
      element: (
        <Suspense fallback={<RouteFallback />}>
          <DevUiPreviewPage />
        </Suspense>
      ),
    });
  }

  routes.push({
    path: '*',
    element: <NotFoundPage />,
  });

  return routes;
}

export function createAppRouter() {
  return createBrowserRouter(buildAppRoutes());
}
