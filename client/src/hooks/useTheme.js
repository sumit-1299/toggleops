import { createContext, useContext } from 'react';
import { DEFAULT_THEME } from '../lib/theme.js';

export const ThemeContext = createContext(null);

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error(
      `useTheme must be used within a ThemeProvider (default: ${DEFAULT_THEME})`,
    );
  }
  return context;
}
