import { useCallback, useEffect, useState } from 'react';
import {
  Box, Button, Card, CardContent, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText,
  DialogTitle, IconButton, Stack, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import { addDays, currentWeekStart, formatDate, nextWeekStart } from '../dates.js';

/** Telefon (ekran węższy niż 600 px) – tabele zamieniamy wtedy na karty, okna dialogowe na pełny ekran. */
export function useIsMobile() {
  const theme = useTheme();
  return useMediaQuery(theme.breakpoints.down('sm'), { noSsr: true });
}

/** Jeden wiersz tabeli w wersji na telefon: tytuł, szary opis, dowolna treść i przyciski akcji po prawej. */
export function RowCard({ title, meta, children, actions, highlighted = false, muted = false }) {
  return (
    <Card sx={{ opacity: muted ? 0.55 : 1, borderColor: highlighted ? 'primary.main' : undefined }}>
      <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 }, display: 'flex', gap: 1, alignItems: 'flex-start' }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 500 }}>{title}</Typography>
          {meta && <Typography variant="body2" color="text.secondary" sx={{ wordBreak: 'break-word' }}>{meta}</Typography>}
          {children}
        </Box>
        {actions && <Stack direction="row" sx={{ flexShrink: 0, mt: -0.5, mr: -1 }}>{actions}</Stack>}
      </CardContent>
    </Card>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <Stack
      direction={{ xs: 'column', sm: 'row' }}
      spacing={2}
      sx={{ mb: 3, alignItems: { xs: 'stretch', sm: 'center' }, justifyContent: 'space-between' }}
    >
      <Box>
        <Typography variant="h5">{title}</Typography>
        {subtitle && <Typography color="text.secondary">{subtitle}</Typography>}
      </Box>
      {children && (
        <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', alignItems: 'center' }}>
          {children}
        </Stack>
      )}
    </Stack>
  );
}

/** Przełącznik "obecny / przyszły tydzień" + strzałki do pozostałych tygodni (jak w starej aplikacji). */
export function WeekPicker({ value, onChange }) {
  const cur = currentWeekStart();
  const next = nextWeekStart();
  const selected = value === cur ? 'cur' : value === next ? 'next' : null;
  return (
    <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
      <ToggleButtonGroup
        exclusive
        size="small"
        color="primary"
        value={selected}
        onChange={(e, v) => v && onChange(v === 'cur' ? cur : next)}
      >
        <ToggleButton value="cur">Obecny tydzień</ToggleButton>
        <ToggleButton value="next">Przyszły tydzień</ToggleButton>
      </ToggleButtonGroup>
      <Stack direction="row" sx={{ alignItems: 'center' }}>
        <IconButton size="small" onClick={() => onChange(addDays(value, -7))} aria-label="poprzedni tydzień">
          <ChevronLeftIcon />
        </IconButton>
        <Typography variant="body2" sx={{ minWidth: 170, textAlign: 'center' }}>
          {formatDate(value)} – {formatDate(addDays(value, 4))}
        </Typography>
        <IconButton size="small" onClick={() => onChange(addDays(value, 7))} aria-label="następny tydzień">
          <ChevronRightIcon />
        </IconButton>
      </Stack>
    </Stack>
  );
}

export function ConfirmDialog({ open, title, text, confirmLabel = 'Usuń', onConfirm, onClose }) {
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <DialogContentText>{text}</DialogContentText>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Anuluj</Button>
        <Button color="error" variant="contained" onClick={onConfirm}>{confirmLabel}</Button>
      </DialogActions>
    </Dialog>
  );
}

export function Loading() {
  return (
    <Box sx={{ display: 'grid', placeItems: 'center', py: 8 }}>
      <CircularProgress />
    </Box>
  );
}

/** Ładuje dane funkcją async i przeładowuje je, gdy zmienią się zależności. */
export function useLoad(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(loader, deps);

  const reload = useCallback(() => {
    let cancelled = false;
    setState((s) => ({ ...s, loading: true, error: null }));
    load()
      .then((data) => !cancelled && setState({ data, loading: false, error: null }))
      .catch((error) => !cancelled && setState((s) => ({ ...s, loading: false, error })));
    return () => { cancelled = true; };
  }, [load]);

  useEffect(() => reload(), [reload]);
  return { ...state, reload };
}
