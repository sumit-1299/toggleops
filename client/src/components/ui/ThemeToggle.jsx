import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../hooks/useTheme.js';
import { Button } from './Button.jsx';

export function ThemeToggle({ className, showLabel = false }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';
  const actionLabel = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <Button
      variant="secondary"
      size={showLabel ? 'sm' : 'icon'}
      onClick={toggleTheme}
      aria-label={actionLabel}
      title={actionLabel}
      className={className}
    >
      {isDark ? (
        <Sun className="h-4 w-4 text-text-secondary" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-text-secondary" aria-hidden="true" />
      )}
      {showLabel && <span>{isDark ? 'Light mode' : 'Dark mode'}</span>}
    </Button>
  );
}
