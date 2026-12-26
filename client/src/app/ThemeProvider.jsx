import { useCallback, useEffect, useMemo, useState } from 'react';
import { ThemeContext } from '../hooks/useTheme.js';
import {
  applyThemeToDocument,
  isValidTheme,
  persistTheme,
  resolveInitialTheme,
} from '../lib/theme.js';

export function ThemeProvider({ children, defaultTheme }) {
  const [theme, setThemeState] = useState(() =>
    isValidTheme(defaultTheme) ? defaultTheme : resolveInitialTheme(),
  );

  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  const setTheme = useCallback((nextTheme) => {
    if (!isValidTheme(nextTheme)) return;
    setThemeState(nextTheme);
    persistTheme(nextTheme);
    applyThemeToDocument(nextTheme);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((current) => {
      const next = current === 'dark' ? 'light' : 'dark';
      persistTheme(next);
      applyThemeToDocument(next);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({
      theme,
      isDark: theme === 'dark',
      setTheme,
      toggleTheme,
    }),
    [theme, setTheme, toggleTheme],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
