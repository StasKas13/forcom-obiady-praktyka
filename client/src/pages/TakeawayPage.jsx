import { useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, IconButton, LinearProgress, Stack, TextField, Tooltip,
  Typography,
} from '@mui/material';
import DeleteIcon from '@mui/icons-material/Delete';
import AddIcon from '@mui/icons-material/Add';
import PlaceIcon from '@mui/icons-material/Place';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useNotify } from '../notify.jsx';
import { ConfirmDialog, Loading, PageHeader, useLoad } from '../components/common.jsx';
import { mondayOf, nearestWorkday } from '../dates.js';
import { dishText, personText, pickupText, useGiveaways, whenText } from '../giveaways.jsx';

const PICKUP_KEY = 'obiady.gorkaOdbior';

function Section({ title, subtitle, children }) {
  return (
    <Box>
      <Typography variant="h6" sx={{ mb: 0.25 }}>{title}</Typography>
      {subtitle && <Typography variant="body2" color="text.secondary" sx={{ mb: 1.25 }}>{subtitle}</Typography>}
      <Stack spacing={1.25}>{children}</Stack>
    </Box>
  );
}

/** Jedna pozycja do wzięcia: data, danie, skąd odebrać, przycisk. */
function TakeCard({ date, title, lines, action, highlighted = false, children }) {
  return (
    <Card sx={{ borderColor: highlighted ? 'success.main' : undefined }}>
      <CardContent sx={{ display: 'flex', gap: 2, alignItems: 'center', flexWrap: 'wrap', '&:last-child': { pb: 2 } }}>
        <Box sx={{ flex: 1, minWidth: 220 }}>
          <Chip label={whenText(date)} size="small" color={whenText(date) === 'dziś' ? 'primary' : 'default'} sx={{ mb: 0.75 }} />
          <Typography sx={{ fontWeight: 600 }}>{title}</Typography>
          {lines.filter(Boolean).map((l, i) => (
            <Typography key={i} variant="body2" color="text.secondary">{l}</Typography>
          ))}
          {children}
        </Box>
        {action}
      </CardContent>
    </Card>
  );
}

/** Admin: dodawanie obiadów z górki i podgląd, kto je zaklepał. */
function SurplusAdmin({ onChanged }) {
  const notify = useNotify();
  const list = useLoad(() => api('/admin/surplus'), []);
  const [form, setForm] = useState(() => {
    let pickup = '';
    try { pickup = localStorage.getItem(PICKUP_KEY) || ''; } catch { /* brak dostępu */ }
    return { date: nearestWorkday(), description: '', quantity: 1, pickup, note: '' };
  });
  const [deleting, setDeleting] = useState(null);
  const menu = useLoad(() => api(`/menu?week=${mondayOf(form.date)}`), [form.date]);
  const day = menu.data?.days.find((d) => d.date === form.date);
  const suggestions = day ? [...day.mains, ...day.soups].map((i) => i.description) : [];
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const add = async () => {
    try {
      await api('/admin/surplus', { method: 'POST', body: { ...form, quantity: Number(form.quantity) } });
      try { localStorage.setItem(PICKUP_KEY, form.pickup); } catch { /* brak dostępu */ }
      notify('Dodano – wszyscy dostaną powiadomienie.');
      setForm({ ...form, description: '', quantity: 1, note: '' });
      list.reload();
      onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  };
  const remove = async () => {
    try {
      await api(`/admin/surplus/${deleting.id}`, { method: 'DELETE' });
      notify('Usunięto.');
      list.reload();
      onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
    setDeleting(null);
  };

  return (
    <Card sx={{ borderColor: 'primary.main' }}>
      <CardContent>
        <Typography variant="h6">Dodaj obiady z górki</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Nadwyżka do rozdania (np. dodatkowe porcje od dostawcy). Każdy może zaklepać jedną porcję.
        </Typography>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField type="date" label="Dzień" value={form.date} onChange={set('date')} slotProps={{ inputLabel: { shrink: true } }} />
            <Autocomplete
              freeSolo
              fullWidth
              options={suggestions}
              value={form.description}
              inputValue={form.description}
              onChange={(e, v) => setForm((f) => ({ ...f, description: v ?? '' }))}
              onInputChange={(e, v) => setForm((f) => ({ ...f, description: v }))}
              renderInput={(params) => <TextField {...params} label="Danie" placeholder="z menu tego dnia albo dowolny opis" />}
            />
            <TextField type="number" label="Porcji" value={form.quantity} onChange={set('quantity')} sx={{ width: { sm: 110 } }} slotProps={{ htmlInput: { min: 1, max: 500 } }} />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Miejsce odbioru" placeholder="np. kuchnia na parterze" value={form.pickup} onChange={set('pickup')} fullWidth />
            <TextField label="Notatka (opcjonalnie)" value={form.note} onChange={set('note')} fullWidth />
          </Stack>
          <Box>
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={add}
              disabled={!form.description.trim() || !form.pickup.trim() || !(Number(form.quantity) > 0)}
            >
              Dodaj do obiadów do wzięcia
            </Button>
          </Box>
        </Stack>

        {list.data?.surplus.length > 0 && (
          <Stack spacing={1} sx={{ mt: 3 }}>
            <Typography variant="overline" color="text.secondary">Dodane przez admina</Typography>
            {list.data.surplus.map((s) => (
              <Stack key={s.id} direction="row" spacing={1} sx={{ alignItems: 'flex-start', p: 1, borderRadius: 1, bgcolor: 'action.hover' }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2"><b>{whenText(s.date)}</b> · {s.description} · {s.claimed}/{s.quantity} zaklepanych · {s.pickup}</Typography>
                  {s.claimers.length > 0 && (
                    <Typography variant="caption" color="text.secondary">Zaklepali: {s.claimers.join(', ')}</Typography>
                  )}
                </Box>
                <Tooltip title="Usuń">
                  <IconButton size="small" onClick={() => setDeleting(s)}><DeleteIcon fontSize="small" /></IconButton>
                </Tooltip>
              </Stack>
            ))}
          </Stack>
        )}
      </CardContent>
      <ConfirmDialog
        open={!!deleting}
        title="Usunąć obiady z górki?"
        text={deleting ? `${deleting.description} (${whenText(deleting.date)}). ${deleting.claimed ? `Zaklepane porcje (${deleting.claimed}) też przepadną.` : ''}` : ''}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </Card>
  );
}

/** Obiady do wzięcia: oddane przez osoby z wszystkich pięter + górka od admina. */
export default function TakeawayPage() {
  const { isAdmin } = useAuth();
  const notify = useNotify();
  const { data, refresh } = useGiveaways();
  const [busy, setBusy] = useState(null);

  const run = async (key, fn, okMsg) => {
    setBusy(key);
    try {
      await fn();
      notify(okMsg);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(null);
      refresh();
    }
  };

  if (!data) return <Loading />;
  const surplusOpen = data.surplus.filter((s) => !s.claimedByMe);
  const surplusMine = data.surplus.filter((s) => s.claimedByMe);
  const hasMine = data.mine.length + data.claimedByMe.length + surplusMine.length > 0;
  const nothing = data.available.length === 0 && surplusOpen.length === 0;

  return (
    <>
      <PageHeader
        title="Obiady do wzięcia"
        subtitle="Obiady oddane przez osoby ze wszystkich pięter i nadwyżka z górki. Kto pierwszy, ten lepszy."
      />
      <Stack spacing={3}>
        {isAdmin && <SurplusAdmin onChanged={refresh} />}

        {hasMine && (
          <Section title="Twoje">
            {data.claimedByMe.map((g) => (
              <TakeCard key={`c${g.id}`} date={g.date} title={dishText(g)} highlighted
                lines={[`Zaklepany od: ${personText(g.giver)}`, `Odbiór: ${pickupText(g)}`]}
                action={<Chip label="Zaklepany" color="success" />}
              />
            ))}
            {surplusMine.map((s) => (
              <TakeCard key={`s${s.id}`} date={s.date} title={s.description} highlighted
                lines={[`Z górki · odbiór: ${s.pickup}`, s.note]}
                action={(
                  <Stack sx={{ alignItems: 'center' }} spacing={0.5}>
                    <Chip label="Zaklepany" color="success" />
                    <Button size="small" color="inherit" disabled={busy === `us${s.id}`}
                      onClick={() => run(`us${s.id}`, () => api(`/giveaways/surplus/${s.id}/claim`, { method: 'DELETE' }), 'Zrezygnowano – porcja wróciła do puli.')}>
                      Rezygnuję
                    </Button>
                  </Stack>
                )}
              />
            ))}
            {data.mine.map((g) => (
              <TakeCard key={`m${g.id}`} date={g.date} title={`Oddajesz: ${dishText(g)}`}
                lines={[g.status === 'claimed'
                  ? `Zaklepał(a): ${personText(g.claimer)} (piętro ${g.claimer.floor}) – odbierze go od Ciebie.`
                  : 'Czeka, aż ktoś go zaklepie.']}
                action={g.status === 'claimed' ? <Chip label="Zaklepany" color="success" /> : (
                  <Button color="inherit" disabled={busy === `m${g.id}`}
                    onClick={() => run(`m${g.id}`, () => api(`/giveaways/${g.id}`, { method: 'DELETE' }), 'W porządku – obiad zostaje Twój.')}>
                    Jednak jem
                  </Button>
                )}
              />
            ))}
          </Section>
        )}

        {nothing && (
          <Alert severity="info">Na razie nie ma obiadów do wzięcia. Damy znać powiadomieniem, gdy coś się pojawi.</Alert>
        )}

        {data.available.length > 0 && (
          <Section title="Od kolegów" subtitle="Osoby z różnych pięter, które nie zjedzą swojego obiadu.">
            {data.available.map((g) => (
              <TakeCard key={`a${g.id}`} date={g.date} title={dishText(g)}
                lines={[`Oddaje: ${personText(g.giver)}`]}
                action={(
                  <Button variant="contained" color="success" disabled={busy === `a${g.id}`}
                    onClick={() => run(`a${g.id}`, () => api(`/giveaways/${g.id}/claim`, { method: 'POST' }), `Zaklepane! Odbierz obiad: ${pickupText(g)}.`)}>
                    Biorę
                  </Button>
                )}
              >
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
                  <PlaceIcon fontSize="small" color="action" />
                  <Typography variant="body2">Odbiór: {pickupText(g)}</Typography>
                </Stack>
              </TakeCard>
            ))}
          </Section>
        )}

        {surplusOpen.length > 0 && (
          <Section title="Z górki" subtitle="Nadwyżka dodana przez administratora – jedna porcja na osobę.">
            {surplusOpen.map((s) => (
              <TakeCard key={`o${s.id}`} date={s.date} title={s.description}
                lines={[s.note]}
                action={s.remaining > 0 ? (
                  <Button variant="contained" color="success" disabled={busy === `o${s.id}`}
                    onClick={() => run(`o${s.id}`, () => api(`/giveaways/surplus/${s.id}/claim`, { method: 'POST' }), `Zaklepane! Odbiór: ${s.pickup}.`)}>
                    Biorę
                  </Button>
                ) : <Chip label="Wszystko rozdane" />}
              >
                <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mt: 0.5 }}>
                  <PlaceIcon fontSize="small" color="action" />
                  <Typography variant="body2">Odbiór: {s.pickup}</Typography>
                </Stack>
                <Box sx={{ mt: 1, maxWidth: 260 }}>
                  <LinearProgress variant="determinate" value={(100 * s.claimed) / s.quantity} color="success" sx={{ height: 6, borderRadius: 3 }} />
                  <Typography variant="caption" color="text.secondary">Zostało {s.remaining} z {s.quantity} porcji</Typography>
                </Box>
              </TakeCard>
            ))}
          </Section>
        )}
      </Stack>
    </>
  );
}
