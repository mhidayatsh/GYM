const THEME_STORAGE_KEY = 'fitpulse_theme';

export function getTheme() {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch (_) {}
  return 'dark';
}

export function applyTheme(theme = getTheme()) {
  const mode = theme === 'light' ? 'light' : 'dark';
  const html = document.documentElement;
  html.classList.remove('light', 'dark');
  html.classList.add(mode);
  html.setAttribute('data-theme', mode);

  document.querySelectorAll('.theme-toggle-icon').forEach((icon) => {
    icon.textContent = mode === 'light' ? 'dark_mode' : 'light_mode';
  });
  document.querySelectorAll('.theme-toggle-label').forEach((lbl) => {
    lbl.textContent = mode === 'light' ? 'Dark' : 'Light';
  });

  return mode;
}

export function toggleTheme() {
  const next = getTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch (_) {}
  return applyTheme(next);
}

export function initTheme() {
  return applyTheme(getTheme());
}
