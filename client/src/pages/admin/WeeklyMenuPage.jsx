import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, CircularProgress, FormControl, IconButton, InputLabel,
  MenuItem, Select,
  Stack, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../../api.js';
import { useNotify } from '../../notify.jsx';
import { Loading, PageHeader, useLoad, WeekPicker } from '../../components/common.jsx';
import { dayName, formatDate, nextWeekStart } from '../../dates.js';

/** Ta sama normalizacja co na serwerze (dishes.js): „ Pierogi  ruskie.” = „pierogi ruskie”. */
const dishKey = (name) => String(name).normalize('NFC').toLowerCase().replace(/\s+/g, ' ')
  .replace(/\s*,\s*/g, ', ').replace(/[\s.]+$/, '').trim();

/**
 * Lista dań jednego dnia z podpowiedziami z katalogu dostawcy.
 * Pod polem: „znane” (powtórka – zapisze się jako to samo danie) albo „nowe danie”.
 */
function DishList({ label, items, onChange, addLabel, catalog }) {
  const byKey = new Map(catalog.map((d) => [dishKey(d.name), d]));
  const set = (i, v) => onChange(items.map((x, j) => (j === i ? v : x)));
  return (
    <Box>
      <Typography variant="overline" color="text.secondary">{label}</Typography>
      <Stack spacing={1}>
        {items.map((value, i) => {
          const known = value.trim() ? byKey.get(dishKey(value)) : null;
          const helper = !value.trim() ? ' '
            : known ? `znane danie${known.timesServed ? ` · było w menu ${known.timesServed}×` : ''}` : 'nowe danie';
          return (
            <Stack key={i} direction="row" spacing={0.5} sx={{ alignItems: 'flex-start' }}>
              <Autocomplete
                freeSolo
                fullWidth
                options={catalog.map((d) => d.name)}
                value={value}
                inputValue={value}
                onChange={(e, v) => set(i, v ?? '')}
                onInputChange={(e, v) => set(i, v)}
                renderInput={(params) => (
                  <TextField
                    {...params}
                    multiline
                    helperText={helper}
                    slotProps={{ formHelperText: { sx: { color: known ? 'success.main' : value.trim() ? 'warning.main' : undefined, mt: 0.25 } } }}
                  />
                )}
              />
              <IconButton size="small" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="usuń" sx={{ mt: 0.5 }}>
                <CloseIcon fontSize="small" />
              </IconButton>
            </Stack>
          );
        })}
        <Button size="small" startIcon={<AddIcon />} onClick={() => onChange([...items, ''])} sx={{ alignSelf: 'flex-start' }}>
          {addLabel}
        </Button>
      </Stack>
    </Box>
  );
}

export default function WeeklyMenuPage() {
  const notify = useNotify();
  const [weekStart, setWeekStart] = useState(nextWeekStart());
  const [supplierId, setSupplierId] = useState('');
  const [text, setText] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [days, setDays] = useState(null);
  const [saving, setSaving] = useState(false);

  const suppliers = useLoad(async () => (await api('/admin/suppliers')).suppliers.filter((s) => s.active), []);
  useEffect(() => {
    if (!supplierId && suppliers.data?.length) setSupplierId(suppliers.data[0].id);
  }, [suppliers.data, supplierId]);

  const menu = useLoad(
    async () => (supplierId ? api(`/admin/menu/weekly?week=${weekStart}&supplierId=${supplierId}`) : null),
    [weekStart, supplierId],
  );
  useEffect(() => {
    setDays(menu.data?.days ?? null);
    setWarnings([]);
  }, [menu.data]);

  // Katalog dań dostawcy (powtórki z wcześniejszych tygodni) – do podpowiedzi i oznaczeń „znane / nowe”.
  const catalog = useLoad(
    async () => (supplierId ? (await api(`/admin/menu/dishes?supplierId=${supplierId}`)).dishes : []),
    [supplierId],
  );
  const catalogFor = (category) => (catalog.data ?? []).filter((d) => d.category === category);

  const llm = useLoad(() => api('/admin/menu/weekly/llm-status'), []);
  const [parsing, setParsing] = useState(null); // 'basic' | 'ai' | null

  const parse = async (mode) => {
    setParsing(mode);
    try {
      const path = mode === 'ai' ? '/admin/menu/weekly/parse-ai' : '/admin/menu/weekly/parse';
      const r = await api(path, { method: 'POST', body: { text, weekStart } });
      setDays(r.days);
      setWarnings(r.warnings);
      notify('Rozpoznano menu – sprawdź i popraw dania poniżej, potem zapisz.', 'info');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setParsing(null);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await api('/admin/menu/weekly', { method: 'PUT', body: { weekStart, supplierId, days } });
      notify(`Menu zapisane: ${r.dishes.reused} dań znanych z wcześniejszych menu, ${r.dishes.created} nowych.`);
      setText('');
      menu.reload();
      catalog.reload();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateDay = (date, patch) => setDays(days.map((d) => (d.date === date ? { ...d, ...patch } : d)));

  return (
    <>
      <PageHeader title="Zmienne menu" subtitle="Wklej mail od restauracji – dania zostaną rozpisane na dni tygodnia">
        <WeekPicker value={weekStart} onChange={setWeekStart} />
      </PageHeader>

      {suppliers.data?.length === 0 && <Alert severity="info">Najpierw dodaj dostawcę w zakładce „Dostawcy”.</Alert>}

      {suppliers.data?.length > 0 && (
        <Stack spacing={2}>
          <Card>
            <CardContent>
              <Stack spacing={2}>
                <FormControl size="small" sx={{ maxWidth: 320 }}>
                  <InputLabel>Wybierz dostawcę</InputLabel>
                  <Select label="Wybierz dostawcę" value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                    {suppliers.data.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
                  </Select>
                </FormControl>
                <TextField
                  label="Treść maila z menu"
                  placeholder={'Poniedziałek 07.12\nKotlet schabowy, ziemniaki, kapusta\nPierogi ruskie\nZupa: ogórkowa\n\nWtorek 08.12\n…'}
                  multiline
                  minRows={6}
                  maxRows={16}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
                <Stack direction="row" spacing={1.5} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                  {llm.data?.enabled && (
                    <Button
                      variant="contained"
                      startIcon={parsing === 'ai' ? <CircularProgress size={18} color="inherit" /> : <AutoAwesomeIcon />}
                      onClick={() => parse('ai')}
                      disabled={!text.trim() || !!parsing}
                    >
                      {parsing === 'ai' ? 'AI czyta mail… (to może potrwać)' : 'Rozpoznaj z AI'}
                    </Button>
                  )}
                  <Button
                    variant="outlined"
                    startIcon={<AutoFixHighIcon />}
                    onClick={() => parse('basic')}
                    disabled={!text.trim() || !!parsing}
                  >
                    Rozpoznaj dania{llm.data?.enabled ? ' (bez AI)' : ''}
                  </Button>
                  <Typography variant="caption" color="text.secondary">
                    Rozpoznane dania zastąpią siatkę poniżej (niezapisane zmiany przepadną).
                  </Typography>
                </Stack>
                {llm.data?.enabled && (
                  <Typography variant="caption" color="text.secondary">
                    {llm.data.provider === 'ollama'
                      ? `„Rozpoznaj z AI” używa lokalnego modelu (${llm.data.model} w Ollamie) – mail nie opuszcza komputera. Trwa zwykle 30–60 s, pierwszy raz dłużej.`
                      : `„Rozpoznaj z AI” wysyła treść maila do Claude (${llm.data.model}). Trwa zwykle kilkanaście sekund.`}
                    {' '}Zwykłe rozpoznawanie działa od razu.
                  </Typography>
                )}
                {llm.data?.enabled && !llm.data.ready && llm.data.hint && (
                  <Alert severity="warning" sx={{ py: 0 }}>AI niegotowe: {llm.data.hint}</Alert>
                )}
                {warnings.length > 0 && (
                  <Alert severity="warning">
                    {warnings.map((w) => <div key={w}>{w}</div>)}
                  </Alert>
                )}
              </Stack>
            </CardContent>
          </Card>

          {menu.error && <Alert severity="error">{menu.error.message}</Alert>}
          {menu.loading && !days ? <Loading /> : days && (
            <>
              <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(250px, 1fr))' }}>
                {days.map((d) => (d.holiday ? (
                  <Card key={d.date} sx={{ bgcolor: 'action.hover' }}>
                    <CardHeader title={dayName(d.date)} subheader={formatDate(d.date)} sx={{ pb: 0 }} />
                    <CardContent>
                      <Typography sx={{ fontWeight: 600 }} color="secondary">Święto: {d.holiday}</Typography>
                      <Typography variant="body2" color="text.secondary">Tego dnia nie ma menu i nie da się zamawiać.</Typography>
                    </CardContent>
                  </Card>
                ) : (
                  <Card key={d.date}>
                    <CardHeader title={dayName(d.date)} subheader={formatDate(d.date)} sx={{ pb: 0 }} />
                    <CardContent>
                      <Stack spacing={2}>
                        <DishList
                          label="Dania główne"
                          items={d.mains}
                          addLabel="Danie"
                          catalog={catalogFor('main')}
                          onChange={(mains) => updateDay(d.date, { mains })}
                        />
                        <DishList
                          label="Zupa"
                          items={d.soups}
                          addLabel="Zupa"
                          catalog={catalogFor('soup')}
                          onChange={(soups) => updateDay(d.date, { soups })}
                        />
                      </Stack>
                    </CardContent>
                  </Card>
                )))}
              </Box>
              <Box>
                <Button variant="contained" size="large" startIcon={<SaveIcon />} onClick={save} disabled={saving}>
                  Zapisz menu
                </Button>
              </Box>
            </>
          )}
        </Stack>
      )}
    </>
  );
}
