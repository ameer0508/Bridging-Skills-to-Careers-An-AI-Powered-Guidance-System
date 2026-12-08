/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuthStore } from '../store/authStore';

export type Theme = 'dark' | 'light' | 'system';

interface ThemeContextProps {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: 'dark' | 'light';
}

const THEME_STORAGE_KEY = 'skillbridge-theme';
const ThemeContext = createContext<ThemeContextProps | undefined>(undefined);

function getSystemTheme(): 'dark' | 'light' {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function readStoredTheme(): Theme | null {
  try {
    const val = localStorage.getItem(THEME_STORAGE_KEY);
    if (val === 'light' || val === 'dark' || val === 'system') return val;
  } catch {
    // ignore storage errors
  }
  return null;
}

export const ThemeProvider: React.FC<{ defaultTheme?: Theme; children: React.ReactNode }> = ({
  defaultTheme = 'system',
  children,
}) => {
  const { user, accessToken, updateUser } = useAuthStore();
  const [theme, setThemeState] = useState<Theme>(() => readStoredTheme() ?? defaultTheme);
  const [systemTheme, setSystemTheme] = useState<'dark' | 'light'>(getSystemTheme);

  // Listen to OS preference changes when theme === 'system'
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setSystemTheme(mq.matches ? 'dark' : 'light');
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  // Sync saved server preference when signing in if no local explicit override was set first
  useEffect(() => {
    const serverPref = user?.themePreference;
    if (!serverPref) return;
    const stored = readStoredTheme();
    if (!stored && (serverPref === 'light' || serverPref === 'dark')) {
      setThemeState(serverPref);
      try {
        localStorage.setItem(THEME_STORAGE_KEY, serverPref);
      } catch {
        // ignore
      }
    }
  }, [user?.id, user?.themePreference]);

  const resolvedTheme: 'dark' | 'light' = useMemo(
    () => (theme === 'system' ? systemTheme : theme),
    [theme, systemTheme]
  );

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add(resolvedTheme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', resolvedTheme === 'dark' ? '#000000' : '#ffffff');
    }
  }, [resolvedTheme]);

  const setTheme = (next: Theme) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    if (accessToken && user) {
      updateUser({ themePreference: next });
      import('../lib/axios')
        .then(m => m.default.put('/users/me', { themePreference: next }))
        .catch(() => undefined);
    }
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, resolvedTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
