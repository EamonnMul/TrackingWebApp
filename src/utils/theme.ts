/** Light/dark preference, stored on this device. Dark unless changed. */
export function isDark(): boolean {
  return localStorage.getItem('theme') !== 'light';
}

export function applyTheme(dark: boolean): void {
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('theme', dark ? 'dark' : 'light');
}
