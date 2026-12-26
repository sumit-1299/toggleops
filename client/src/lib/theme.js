export const THEME_STORAGE_KEY = 'toggleops-theme';
export const DEFAULT_THEME = 'dark';
export const SUPPORTED_THEMES = Object.freeze(['dark', 'light']);

export function isValidTheme(value) {
  return value === 'dark' || value === 'light';
}

export function getStoredTheme() {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isValidTheme(value) ? value : null;
  } catch {
    return null;
  }
}

export function persistTheme(theme) {
  if (!isValidTheme(theme)) return false;

  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return false;
    }
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    return true;
  } catch {
    return false;
  }
}

export function resolveInitialTheme() {
  return getStoredTheme() ?? DEFAULT_THEME;
}

export function applyThemeToDocument(theme) {
  if (typeof document === 'undefined') return;

  const resolved = isValidTheme(theme) ? theme : DEFAULT_THEME;
  const root = document.documentElement;

  root.classList.remove('light', 'dark');
  root.classList.add(resolved);
  root.dataset.theme = resolved;
  root.style.colorScheme = resolved;

  const metaThemeColor = document.querySelector('meta[name="theme-color"]');
  if (metaThemeColor) {
    metaThemeColor.setAttribute('content', resolved === 'dark' ? '#09090B' : '#FAFAFA');
  }
}
