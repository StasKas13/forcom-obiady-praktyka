// Tryb jasny / ciemny: przełącznik w nagłówku, wybór zapamiętany w przeglądarce.
// Bez zapamiętanego wyboru startujemy od ustawienia systemu (telefon / Windows).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CssBaseline, IconButton, ThemeProvider, Tooltip } from '@mui/material';
import DarkModeIcon from '@mui/icons-material/DarkMode';
import LightModeIcon from '@mui/icons-material/LightMode';
import { buildTheme } from './theme.js';

const STORAGE_KEY = 'obiady.motyw';
const ColorModeContext = createContext({ mode: 'light', toggle: () => {} });
export const useColorMode = () => useContext(ColorModeContext);

function initialMode() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* brak dostępu do localStorage */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function ColorModeProvider({ children }) {
  const [mode, setMode] = useState(initialMode);
  const toggle = useCallback(() => {
    setMode((m) => {
      const next = m === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem(STORAGE_KEY, next); } catch { /* brak dostępu */ }
      return next;
    });
  }, []);

  // Kolor paska przeglądarki / systemu na telefonie dopasowany do trybu.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', mode === 'dark' ? '#121417' : '#a51c24');
  }, [mode]);

  const theme = useMemo(() => buildTheme(mode), [mode]);
  const value = useMemo(() => ({ mode, toggle }), [mode, toggle]);
  return (
    <ColorModeContext.Provider value={value}>
      <ThemeProvider theme={theme}>
        <CssBaseline enableColorScheme />
        {children}
      </ThemeProvider>
    </ColorModeContext.Provider>
  );
}

/** Przycisk ☀️/🌙 – pokazuje tryb, na który się przełączy. */
export function ColorModeToggle({ sx }) {
  const { mode, toggle } = useColorMode();
  const dark = mode === 'dark';
  const label = dark ? 'Tryb jasny' : 'Tryb ciemny';
  return (
    <Tooltip title={label}>
      <IconButton color="inherit" onClick={toggle} aria-label={label} sx={sx}>
        {dark ? <LightModeIcon /> : <DarkModeIcon />}
      </IconButton>
    </Tooltip>
  );
}
