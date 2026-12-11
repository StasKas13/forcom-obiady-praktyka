import { createTheme } from '@mui/material/styles';
import { plPL } from '@mui/material/locale';

// Kolory i czcionki z forcom.eu: zieleń Forcom, prawie czarny nagłówek, ciepłe szarości,
// Space Grotesk w nagłówkach i Inter w tekście.
export const FORCOM = {
  green: '#1b9363',
  greenLight: '#2eb27d',
  black: '#0d0d0d',
  gray50: '#f4f2f1',
  gray900: '#1d1d1f',
};

const HEADINGS = '"Space Grotesk", Inter, "Segoe UI", Arial, sans-serif';

/** Motyw aplikacji: mode = 'light' | 'dark'. */
export function buildTheme(mode) {
  const dark = mode === 'dark';
  const heading = { fontFamily: HEADINGS, fontWeight: 600, letterSpacing: '-0.01em' };
  return createTheme(
    {
      palette: {
        mode,
        // Na ciemnym tle jaśniejsza zieleń z forcom.eu – ciemniejsza ginęłaby w tle.
        primary: dark ? { main: FORCOM.greenLight } : { main: FORCOM.green, contrastText: '#fff' },
        secondary: { main: dark ? '#c4c2bf' : '#404040' },
        // Kolorowe nagłówki z białym tekstem (piętra, karty) – zieleń Forcom w obu trybach.
        brand: { main: FORCOM.green, contrastText: '#fff' },
        background: dark ? { default: FORCOM.black, paper: FORCOM.gray900 } : { default: FORCOM.gray50, paper: '#fff' },
      },
      shape: { borderRadius: 12 },
      typography: {
        fontFamily: 'Inter, "Segoe UI", Arial, sans-serif',
        h1: heading, h2: heading, h3: heading, h4: heading, h5: heading, h6: heading,
        button: { fontWeight: 600, textTransform: 'none', letterSpacing: 0 },
      },
      components: {
        MuiAppBar: {
          defaultProps: { enableColorOnDark: true },
          // Nagłówek jak na forcom.eu: prawie czarny w obu trybach. backgroundImage: none – w trybie
          // ciemnym MUI rozjaśnia „wyniesione” elementy.
          styleOverrides: {
            colorPrimary: {
              backgroundColor: FORCOM.black,
              color: '#fff',
              backgroundImage: 'none',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
            },
          },
        },
        // Przyciski w kształcie pigułki, jak „Get in touch” na forcom.eu.
        MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 999 } } },
        MuiToggleButton: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
        MuiTab: { styleOverrides: { root: { textTransform: 'none', fontWeight: 600 } } },
        MuiCard: { defaultProps: { variant: 'outlined' } },
        MuiTextField: { defaultProps: { size: 'small' } },
        MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
      },
    },
    plPL,
  );
}
