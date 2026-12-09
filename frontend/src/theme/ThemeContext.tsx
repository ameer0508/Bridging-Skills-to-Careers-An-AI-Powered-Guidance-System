/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect } from 'react';
import { useAuthStore } from '../store/authStore';

export type Theme = 'light';

interface ThemeContextProps {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  resolvedTheme: 'light';
}

const THEME_STORAGE_KEY = 'skillbridge-theme';
const ThemeContext = createContext<ThemeContextProps | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accessToken, updateUser } = useAuthStore();
  const theme: Theme = 'light';
  const resolvedTheme = 'light';

  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('light', 'dark');
    root.classList.add('light');
    root.style.colorScheme = 'light';
    try {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
    } catch {
      // Storage may be unavailable.
    }
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', '#ffffff');
    }
  }, []);

  const persistLightPreference = () => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, 'light');
    } catch {
      // ignore
    }
    if (accessToken && user) {
      updateUser({ themePreference: 'light' });
      import('../lib/axios')
        .then(m => m.default.put('/users/me', { themePreference: 'light' }))
        .catch(() => undefined);
    }
  };

  useEffect(() => {
    if (!accessToken || !user || user.themePreference === 'light') return;
    updateUser({ themePreference: 'light' });
    import('../lib/axios')
      .then(m => m.default.put('/users/me', { themePreference: 'light' }))
      .catch(() => undefined);
  }, [accessToken, user, updateUser]);

  return (
    <ThemeContext.Provider value={{ theme, setTheme: persistLightPreference, resolvedTheme }}>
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
