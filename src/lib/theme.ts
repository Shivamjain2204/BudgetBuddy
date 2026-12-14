import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, createElement, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeColors = {
  bg: string;
  card: string;
  cardAlt: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryText: string;
  income: string;
  warning: string;
  danger: string;
  inputBg: string;
  ai: string;
};

// Dark theme
export const darkColors: ThemeColors = {
  bg: '#0B0F14',
  card: '#151B23',
  cardAlt: '#1C242E',
  border: '#263040',
  text: '#E6EDF3',
  textMuted: '#8B98A9',
  primary: '#4ADE80', // green
  primaryText: '#06210F',
  income: '#38BDF8', // blue for income
  warning: '#FBBF24',
  danger: '#F87171',
  inputBg: '#10161D',
  ai: '#C084FC', // purple for AI features
};

// Light theme (default): soft grey background instead of pure white, easier on the eyes
export const lightColors: ThemeColors = {
  bg: '#F1F4F8',
  card: '#FFFFFF',
  cardAlt: '#E7ECF2',
  border: '#DCE3EB',
  text: '#0F172A',
  textMuted: '#5B6B7F',
  primary: '#16A34A',
  primaryText: '#FFFFFF',
  income: '#0284C7',
  warning: '#B45309',
  danger: '#DC2626',
  inputBg: '#F8FAFC',
  ai: '#9333EA',
};

export const radius = { sm: 8, md: 12, lg: 18 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 };

// ---------- Light / dark mode ----------

export type ThemeMode = 'system' | 'light' | 'dark';
const STORAGE_KEY = 'theme-mode';

type ThemeState = {
  mode: ThemeMode; // what the user picked
  isDark: boolean; // what is actually showing
  colors: ThemeColors;
  setMode: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeState>({
  mode: 'light',
  isDark: false,
  colors: lightColors,
  setMode: () => {},
});

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme(); // the phone's own setting
  const [mode, setModeState] = useState<ThemeMode>('light'); // default for new users

  // Load the saved choice
  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((saved) => {
        if (saved === 'system' || saved === 'light' || saved === 'dark') setModeState(saved);
      })
      .catch(() => {});
  }, []);

  const value = useMemo<ThemeState>(() => {
    const isDark = mode === 'system' ? system !== 'light' : mode === 'dark';
    return {
      mode,
      isDark,
      colors: isDark ? darkColors : lightColors,
      setMode: (m) => {
        setModeState(m);
        AsyncStorage.setItem(STORAGE_KEY, m).catch(() => {});
      },
    };
  }, [mode, system]);

  return createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme() {
  return useContext(ThemeContext);
}

export function useColors() {
  return useContext(ThemeContext).colors;
}

// Build a StyleSheet from the current colours; rebuilds only when the theme changes
export function useThemedStyles<T>(factory: (colors: ThemeColors) => T): T {
  const colors = useColors();
  return useMemo(() => factory(colors), [colors, factory]);
}
