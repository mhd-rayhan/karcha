import { useEffect, useState } from 'preact/hooks';
import { settings, updateSettings } from '@/store';

export function useTheme() {
  const currentTheme = settings.value.theme;
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false,
  );

  const effectiveTheme: 'light' | 'dark' =
    currentTheme === 'system' ? (systemPrefersDark ? 'dark' : 'light') : currentTheme;

  useEffect(() => {
    const isDark = effectiveTheme === 'dark';
    if (isDark) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    try {
      localStorage.setItem('kharcha_theme', currentTheme);
    } catch {
      // Ignore storage access errors
    }
  }, [currentTheme, effectiveTheme]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const listener = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, []);

  const setTheme = (theme: 'light' | 'dark' | 'system') => {
    updateSettings({ theme });
  };

  const toggleTheme = () => {
    setTheme(effectiveTheme === 'dark' ? 'light' : 'dark');
  };

  return { theme: currentTheme, effectiveTheme, setTheme, toggleTheme };
}
