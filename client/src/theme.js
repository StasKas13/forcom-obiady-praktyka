import { createTheme } from '@mui/material/styles';
import { plPL } from '@mui/material/locale';

// Czerwień nawiązuje do nagłówka starej aplikacji Forcom Obiad.
export const theme = createTheme(
  {
    palette: {
      primary: { main: '#a51c24' },
      secondary: { main: '#455a64' },
      background: { default: '#f4f5f7' },
    },
    shape: { borderRadius: 10 },
    typography: {
      fontFamily: 'Roboto, "Segoe UI", Arial, sans-serif',
      h5: { fontWeight: 500 },
    },
    components: {
      MuiButton: { defaultProps: { disableElevation: true } },
      MuiCard: { defaultProps: { variant: 'outlined' } },
      MuiTextField: { defaultProps: { size: 'small' } },
      MuiTableCell: { styleOverrides: { head: { fontWeight: 600 } } },
    },
  },
  plPL,
);
