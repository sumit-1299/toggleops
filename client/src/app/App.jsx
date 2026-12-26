import { useMemo } from 'react';
import { RouterProvider } from 'react-router-dom';
import { AppProviders } from './AppProviders.jsx';
import { createAppRouter } from './router.jsx';

export function App() {
  const router = useMemo(() => createAppRouter(), []);

  return (
    <AppProviders>
      <RouterProvider router={router} />
    </AppProviders>
  );
}
