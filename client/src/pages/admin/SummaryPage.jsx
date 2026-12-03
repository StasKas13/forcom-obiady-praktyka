import { useMemo, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Card, CardContent, CardHeader, Chip,
  FormControl, IconButton, InputLabel, ListSubheader, MenuItem, Select, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import DeleteIcon from '@mui/icons-material/Delete';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import AddIcon from '@mui/icons-material/Add';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import { api } from '../../api.js';
import { useNotify } from '../../notify.jsx';
import { Loading, PageHeader, useIsMobile, useLoad, WeekPicker } from '../../components/common.jsx';
import { addDays, dayName, formatDate, nextWeekStart } from '../../dates.js';

// Na telefonie w tabeli zostają tylko kolumny „Danie” i „Razem”.
const HIDE_ON_PHONE = { display: { xs: 'none', sm: 'table-cell' } };

/**
 * Eksport do Excela: osobny plik dla każdego dostawcy, bez danych osobowych
 * (arkusz na każdy dzień, kolumny Danie | Ilość | Piętro). Domyślnie wybrany tydzień, maks. ok. 3 miesiące.
 * Plik generuje serwer; zwykły link wystarcza, bo przeglądarka wysyła ciasteczko sesji.
 */
function ExportCard({ weekStart }) {
  const [range, setRange] = useState({ from: weekStart, to: addDays(weekStart, 4) });
  const error = !range.from || !range.to ? 'Podaj obie daty.'
    : range.to < range.from ? 'Data „do” jest wcześniejsza niż „od”.'
      : addDays(range.from, 92) < range.to ? 'Maksymalnie 3 miesiące w jednym pliku.' : '';
  const query = `from=${range.from}&to=${range.to}`;
  const suppliers = useLoad(
    async () => (error ? [] : (await api(`/admin/export/suppliers?${query}`)).suppliers),
    [query, error],
  );
  return (
    <Card>
      <CardContent>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ alignItems: { md: 'flex-start' } }}>
          <Box sx={{ flex: 1 }}>
            <Typography sx={{ fontWeight: 600 }}>Eksport do Excela – plik dla każdego dostawcy</Typography>
            <Typography variant="body2" color="text.secondary">
              Bez danych osobowych: dla każdego dnia osobny arkusz z kolumnami Danie, Ilość, Piętro.
            </Typography>
          </Box>
          <Stack direction="row" spacing={1.5} sx={{ alignItems: 'flex-start' }}>
            <TextField type="date" label="Od" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }} error={!!error} />
            <TextField type="date" label="Do" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })}
              slotProps={{ inputLabel: { shrink: true } }} error={!!error} helperText={error || ' '} />
          </Stack>
        </Stack>
        {!error && (
          <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', mt: 1 }}>
            {suppliers.loading && !suppliers.data && <Typography variant="body2" color="text.secondary">Wczytywanie…</Typography>}
            {suppliers.data?.length === 0 && (
              <Typography variant="body2" color="text.secondary">Brak zamówień w wybranym okresie.</Typography>
            )}
            {suppliers.data?.map((s) => (
              <Button
                key={s.id}
                variant="outlined"
                startIcon={<FileDownloadIcon />}
                component="a"
                href={`/api/admin/export?supplierId=${s.id}&${query}`}
                sx={{ textTransform: 'none' }}
              >
                {s.name} ({s.portions} porcji)
              </Button>
            ))}
          </Stack>
        )}
      </CardContent>
    </Card>
  );
}

/** Tekst zamówienia do wklejenia w mail do restauracji. */
function orderText(supplier, weekStart) {
  const lines = [`Zamówienie Forcom – ${supplier.name}`, `Tydzień ${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 4))}`, ''];
  for (const d of supplier.days) {
    if (d.items.length === 0) continue;
    lines.push(`${dayName(d.date)} ${formatDate(d.date)}:`);
    for (const i of d.items) lines.push(`  - ${i.description}: ${i.total} szt.`);
    lines.push('');
  }
  lines.push(`Razem: ${supplier.total} porcji`);
  return lines.join('\n');
}

/** Opcja "danie domyślne": dodatkowe porcje zamawiane przez admina (np. dla gości). */
function DefaultPortions({ weekStart, portions, onChanged }) {
  const notify = useNotify();
  const menu = useLoad(() => api(`/menu?week=${weekStart}`), [weekStart]);
  const [form, setForm] = useState({ date: '', itemId: '', quantity: 1 });
  const day = menu.data?.days.find((d) => d.date === form.date);

  const put = async (date, menuItemId, quantity) => {
    try {
      await api('/admin/default-portions', { method: 'PUT', body: { date, menuItemId, quantity } });
      onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Accordion variant="outlined" disableGutters>
      <AccordionSummary expandIcon={<ExpandMoreIcon />}>
        <Box>
          <Typography>Danie domyślne / dodatkowe porcje <Chip label="opcjonalne" size="small" sx={{ ml: 1 }} /></Typography>
          <Typography variant="body2" color="text.secondary">
            Porcje zamawiane poza pracownikami (np. dla gości). Doliczają się do podsumowania dostawcy.
          </Typography>
        </Box>
      </AccordionSummary>
      <AccordionDetails>
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} sx={{ mb: 2 }}>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel>Dzień</InputLabel>
            <Select label="Dzień" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value, itemId: '' })}>
              {(menu.data?.days ?? []).map((d) => (
                <MenuItem key={d.date} value={d.date}>{dayName(d.date)} {formatDate(d.date)}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <FormControl size="small" sx={{ minWidth: 280, flex: 1 }} disabled={!day}>
            <InputLabel>Danie</InputLabel>
            <Select label="Danie" value={form.itemId} onChange={(e) => setForm({ ...form, itemId: e.target.value })}>
              {day && [
                <ListSubheader key="m">Dania główne</ListSubheader>,
                ...day.mains.map((i) => <MenuItem key={i.id} value={i.id}>{i.description} ({i.supplier})</MenuItem>),
                <ListSubheader key="s">Zupy</ListSubheader>,
                ...day.soups.map((i) => <MenuItem key={i.id} value={i.id}>{i.description} ({i.supplier})</MenuItem>),
              ]}
            </Select>
          </FormControl>
          <TextField
            label="Ilość"
            type="number"
            value={form.quantity}
            onChange={(e) => setForm({ ...form, quantity: e.target.value })}
            sx={{ width: 100 }}
            slotProps={{ htmlInput: { min: 1, max: 999 } }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            disabled={!form.itemId || !(Number(form.quantity) > 0)}
            onClick={() => put(form.date, form.itemId, Number(form.quantity)).then(() => setForm({ ...form, itemId: '', quantity: 1 }))}
          >
            Dodaj
          </Button>
        </Stack>
        {portions.length === 0 ? (
          <Typography variant="body2" color="text.secondary">Brak dodatkowych porcji w tym tygodniu.</Typography>
        ) : (
          <Table size="small">
            <TableBody>
              {portions.map((p) => (
                <TableRow key={`${p.date}-${p.itemId}`}>
                  <TableCell>{dayName(p.date)} {formatDate(p.date)}</TableCell>
                  <TableCell>{p.description} <Typography component="span" variant="body2" color="text.secondary">({p.supplier})</Typography></TableCell>
                  <TableCell align="right">{p.quantity} szt.</TableCell>
                  <TableCell align="right" padding="checkbox">
                    <IconButton size="small" onClick={() => put(p.date, p.itemId, 0)}><DeleteIcon fontSize="small" /></IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </AccordionDetails>
    </Accordion>
  );
}

export default function SummaryPage() {
  const mobile = useIsMobile();
  const notify = useNotify();
  const [weekStart, setWeekStart] = useState(nextWeekStart());
  const { data, loading, error, reload } = useLoad(() => api(`/admin/summary?week=${weekStart}`), [weekStart]);
  const grandTotal = useMemo(() => (data?.suppliers ?? []).reduce((n, s) => n + s.total, 0), [data]);

  const copy = async (supplier) => {
    try {
      await navigator.clipboard.writeText(orderText(supplier, weekStart));
      notify(`Skopiowano zamówienie dla: ${supplier.name}`);
    } catch {
      notify('Nie udało się skopiować do schowka.', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Podsumowanie" subtitle="Ile porcji zamówić u każdego dostawcy">
        <WeekPicker value={weekStart} onChange={setWeekStart} />
      </PageHeader>
      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && (
        <Stack spacing={2}>
          {data.week.isOpen && (
            <Alert severity="warning">
              Zamówienia na ten tydzień są jeszcze otwarte – liczby mogą się zmienić. Zamknij je w „Stan zamówień”.
            </Alert>
          )}
          <ExportCard key={weekStart} weekStart={weekStart} />
          <DefaultPortions weekStart={weekStart} portions={data.defaultPortions} onChanged={reload} />
          {data.suppliers.length === 0 && (
            <Card><CardContent><Typography color="text.secondary">Brak zamówień w tym tygodniu.</Typography></CardContent></Card>
          )}
          {data.suppliers.map((s) => (
            <Card key={s.id}>
              <CardHeader
                title={s.name}
                subheader={`${s.total} porcji w tygodniu${s.email ? ` · ${s.email}` : ''}`}
                action={(
                  <Tooltip title="Kopiuj treść zamówienia do maila">
                    <Button startIcon={<ContentCopyIcon />} onClick={() => copy(s)} sx={{ mt: 1, mr: 1 }}>Kopiuj</Button>
                  </Tooltip>
                )}
              />
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Danie</TableCell>
                      <TableCell align="right" sx={HIDE_ON_PHONE}>Pracownicy</TableCell>
                      <TableCell align="right" sx={HIDE_ON_PHONE}>Dodatkowe</TableCell>
                      <TableCell align="right">Razem</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {s.days.filter((d) => d.items.length > 0).map((d) => [
                      <TableRow key={d.date} sx={{ bgcolor: 'action.hover' }}>
                        <TableCell colSpan={mobile ? 1 : 3}><b>{dayName(d.date)}</b> {formatDate(d.date)}</TableCell>
                        <TableCell align="right"><b>{d.total}</b></TableCell>
                      </TableRow>,
                      ...d.items.map((i) => (
                        <TableRow key={`${d.date}-${i.itemId}`}>
                          <TableCell sx={{ pl: 4 }}>
                            {i.description}
                            {i.category === 'soup' && <Chip label="zupa" size="small" variant="outlined" sx={{ ml: 1, height: 20 }} />}
                          </TableCell>
                          <TableCell align="right" sx={HIDE_ON_PHONE}>{i.ordered}</TableCell>
                          <TableCell align="right" sx={HIDE_ON_PHONE}>{i.extra || ''}</TableCell>
                          <TableCell align="right">{i.total}</TableCell>
                        </TableRow>
                      )),
                    ])}
                  </TableBody>
                </Table>
              </Box>
            </Card>
          ))}
          {data.suppliers.length > 0 && (
            <Typography align="right" color="text.secondary">Łącznie u wszystkich dostawców: <b>{grandTotal}</b> porcji</Typography>
          )}
        </Stack>
      )}
    </>
  );
}
