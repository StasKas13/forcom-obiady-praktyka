// Tryb jasny / ciemny: suwak w nagłówku, wybór zapamiętany w przeglądarce.
// Bez zapamiętanego wyboru startujemy od ustawienia systemu (telefon / Windows).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { CssBaseline, Switch, ThemeProvider, Tooltip } from '@mui/material';
import { styled } from '@mui/material/styles';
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

// Ikony na suwaku (SVG z Material Icons: LightMode / DarkMode) – jako tło, żeby suwak był jednym elementem.
const svg = (path, color) => `url('data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="${color}" d="${path}"/></svg>`,
)}')`;
const SUN = svg('M12 7c-2.76 0-5 2.24-5 5s2.24 5 5 5 5-2.24 5-5-2.24-5-5-5zM2 13h2c.55 0 1-.45 1-1s-.45-1-1-1H2c-.55 0-1 .45-1 1s.45 1 1 1zm18 0h2c.55 0 1-.45 1-1s-.45-1-1-1h-2c-.55 0-1 .45-1 1s.45 1 1 1zM11 2v2c0 .55.45 1 1 1s1-.45 1-1V2c0-.55-.45-1-1-1s-1 .45-1 1zm0 18v2c0 .55.45 1 1 1s1-.45 1-1v-2c0-.55-.45-1-1-1s-1 .45-1 1zM5.99 4.58c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0s.39-1.03 0-1.41L5.99 4.58zm12.37 12.37c-.39-.39-1.03-.39-1.41 0-.39.39-.39 1.03 0 1.41l1.06 1.06c.39.39 1.03.39 1.41 0 .39-.39.39-1.03 0-1.41l-1.06-1.06zm1.06-10.96c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06zM7.05 18.36c.39-.39.39-1.03 0-1.41-.39-.39-1.03-.39-1.41 0l-1.06 1.06c-.39.39-.39 1.03 0 1.41s1.03.39 1.41 0l1.06-1.06z', '#ffffff');
const MOON = svg('M12 3c-4.97 0-9 4.03-9 9s4.03 9 9 9 9-4.03 9-9c0-.46-.04-.92-.1-1.36-.98 1.37-2.58 2.26-4.4 2.26-2.98 0-5.4-2.42-5.4-5.4 0-1.81.89-3.42 2.26-4.4-.44-.06-.9-.1-1.36-.1z', '#1b2440');

/** Suwak: w dzień błękitne niebo ze słońcem, w nocy granat z księżycem. */
const ModeSwitch = styled(Switch)({
  width: 62,
  height: 34,
  padding: 7,
  '& .MuiSwitch-switchBase': {
    margin: 1,
    padding: 0,
    transform: 'translateX(6px)',
    transition: 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1)',
    '&.Mui-checked': {
      transform: 'translateX(22px)',
      '& .MuiSwitch-thumb': { backgroundColor: '#e8eaf6' },
      '& .MuiSwitch-thumb::before': { backgroundImage: MOON },
      '& + .MuiSwitch-track': { opacity: 1, background: 'linear-gradient(135deg, #1b2440 0%, #3a4a7a 100%)' },
    },
    '&.Mui-focusVisible .MuiSwitch-thumb': { outline: '2px solid #fff', outlineOffset: 2 },
  },
  '& .MuiSwitch-thumb': {
    width: 32,
    height: 32,
    backgroundColor: '#f9a825',
    boxShadow: '0 1px 4px rgba(0,0,0,0.35)',
    transition: 'background-color 300ms',
    '&::before': {
      content: "''",
      position: 'absolute',
      inset: 0,
      backgroundImage: SUN,
      backgroundRepeat: 'no-repeat',
      backgroundPosition: 'center',
      backgroundSize: '20px 20px',
    },
  },
  '& .MuiSwitch-track': {
    opacity: 1,
    borderRadius: 10,
    background: 'linear-gradient(135deg, #8fd3f4 0%, #4fa3d9 100%)',
    boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.12)',
    transition: 'background 300ms',
  },
});

/** Przełącznik trybu jasny/ciemny (suwak). */
export function ColorModeToggle({ sx }) {
  const { mode, toggle } = useColorMode();
  const dark = mode === 'dark';
  return (
    <Tooltip title={dark ? 'Tryb ciemny – przełącz na jasny' : 'Tryb jasny – przełącz na ciemny'}>
      <ModeSwitch checked={dark} onChange={toggle} sx={sx} slotProps={{ input: { 'aria-label': 'Tryb ciemny' } }} />
    </Tooltip>
  );
}
