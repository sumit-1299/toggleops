import { useState } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { ThemeProvider } from './ThemeProvider.jsx';
import { useTheme } from '../hooks/useTheme.js';
import { createQueryClient } from './queryClient.js';

function ThemedToaster() {
  const { theme } = useTheme();

  return (
    <Toaster
      theme={theme}
      position="bottom-right"
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'border border-border bg-surface text-text shadow-sm font-sans rounded-lg',
          title: 'text-sm font-medium text-text',
          description: 'text-xs text-text-secondary',
          actionButton: 'bg-accent text-accent-foreground',
          cancelButton: 'bg-bg-secondary text-text',
          closeButton: 'border-border bg-surface text-text-secondary hover:text-text',
        },
      }}
    />
  );
}

export function AppProviders({ children, queryClient: providedQueryClient }) {
  const [queryClient] = useState(() => providedQueryClient ?? createQueryClient());

  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        {children}
        <ThemedToaster />
      </QueryClientProvider>
    </ThemeProvider>
  );
}
