export type Theme = 'dark' | 'light' | 'system'

// index.html applies the stored theme before first paint; this reads what it set.
export function currentTheme(): Theme {
  const theme = document.documentElement.dataset.theme
  return theme === 'light' || theme === 'system' ? theme : 'dark'
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme
  localStorage.setItem('pb-theme', theme)
}
