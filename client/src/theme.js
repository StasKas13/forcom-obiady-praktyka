import { createTheme } from '@mui/material/styles';
import { plPL } from '@mui/material/locale';

// Czerwień nawiązuje do nagłówka starej aplikacji Forcom Obiad – nagłówek ma ją w obu trybach.
const BRAND_RED = '#a51c24';

/** Motyw aplikacji: mode = 'light' | 'dark'. */
export function buildTheme(mode) {
  const dark = mode === 'dark';
  return createTheme(
    {
      palette: {
        mode,
        // Na ciemnym tle firmowa czerwień byłaby za ciemna – w treści używamy jaśniejszego odcienia.
        primary: { main: dark ? '#e35d65' : BRAND_RED },
        secondary: { main: dark ? '#90a4ae' : '#455a64' },
        // Kolorowe nagłówki z białym tekstem (piętra, karty) – firmowa czerwień w obu trybach, dla czytelności.
        brand: { main: BRAND_RED, contrastText: '#fff' },
        background: dark ? { default: '#121417', paper: '#1c1f24' } : { default: '#f4f5f7' },
      },
      shape: { borderRadius: 10 },
      typography: {
        fontFamily: 'Roboto, "Segoe UI", Arial, sans-serif',
        h5: { fontWeight: 500 },
      },
      components: {
        MuiAppBar: {
          defaultProps: { enableColorOnDark: true },
          // backgroundImage: none – w trybie ciemnym MUI rozjaśnia „wyniesione” elementy, nagłówek ma zostać firmowy
          styleOverrides: { colorPrimary: { backgroundColor: BRAND_RED, color: '#fff', backgroundImage: 'none' } },
        },
        MuiButton: { defaultProps: { disableElevation: true } },
        MuiCard: { defaultProps: { variant: 'outlined' } },
        MuiTextField: { defaultProps: { size: 'small' } },
        MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
      },
    },
    plPL,
  );
}
