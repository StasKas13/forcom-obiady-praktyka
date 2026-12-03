import { useMemo, useState } from 'react';
import {
  Alert, Box, Card, CardContent, CardHeader, IconButton, InputAdornment, Stack, TextField, ToggleButton,
  ToggleButtonGroup, Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchIcon from '@mui/icons-material/Search';
import StyleIcon from '@mui/icons-material/Style';
import ViewListIcon from '@mui/icons-material/ViewList';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Loading, PageHeader, useIsMobile, useLoad } from '../components/common.jsx';
import OrderPeopleList from '../components/OrderPeopleList.jsx';
import SwipeColleagues from '../components/SwipeColleagues.jsx';

const MODE_KEY = 'obiady.trybInni';
import { dayName, formatDate, nearestWorkday, shiftWorkday } from '../dates.js';

/** Polska odmiana: 1 osoba zamówiła, 2–4 osoby zamówiły, 5+ osób zamówiło (ale 22 osoby, 12 osób). */
function peopleOrdered(n) {
  if (n === 1) return 'osoba zamówiła';
  const last = n % 10;
  const lastTwo = n % 100;
  return last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 'osoby zamówiły' : 'osób zamówiło';
}

/** Ranking dań z widocznych zamówień. */
function topDishes(people) {
  const map = new Map();
  for (const p of people) {
    for (const [description, supplier, category] of [[p.main, p.mainSupplier, 'main'], [p.soup, p.soupSupplier, 'soup']]) {
      if (!description) continue;
      const key = `${supplier}|${description}`;
      const entry = map.get(key) ?? { description, supplier, category, count: 0 };
      entry.count++;
      map.set(key, entry);
    }
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.description.localeCompare(b.description, 'pl'));
}

/** Zamówienia osób z tego samego piętra (serwer zwraca tylko własne piętro zalogowanej osoby). */
export default function OthersOrdersPage() {
  const { user } = useAuth();
  const [date, setDate] = useState(nearestWorkday());
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useLoad(() => api(`/orders/day?date=${date}`), [date]);
  const mobile = useIsMobile();
  const [mode, setMode] = useState(() => {
    try { return localStorage.getItem(MODE_KEY) || (mobile ? 'swipe' : 'list'); } catch { return mobile ? 'swipe' : 'list'; }
  });
  const changeMode = (m) => {
    setMode(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* prywatne okno */ }
  };

  const people = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.people ?? [])
      .filter((p) => !q || `${p.firstName} ${p.lastName} ${p.main ?? ''} ${p.soup ?? ''}`.toLowerCase().includes(q));
  }, [data, search]);

  const ranking = useMemo(() => topDishes(people), [people]);
  const floor = data?.floor ?? user.floor;

  return (
    <>
      <PageHeader title="Zamówienia innych" subtitle={`Co zamówili koledzy z Twojego piętra (piętro ${floor})`}>
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }}>
          <IconButton onClick={() => setDate(shiftWorkday(date, -1))} aria-label="poprzedni dzień"><ChevronLeftIcon /></IconButton>
          <TextField type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <IconButton onClick={() => setDate(shiftWorkday(date, 1))} aria-label="następny dzień"><ChevronRightIcon /></IconButton>
        </Stack>
      </PageHeader>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
        <ToggleButtonGroup exclusive size="small" color="primary" value={mode} onChange={(e, v) => v && changeMode(v)}>
          <ToggleButton value="swipe"><StyleIcon fontSize="small" sx={{ mr: 0.75 }} />Karty</ToggleButton>
          <ToggleButton value="list"><ViewListIcon fontSize="small" sx={{ mr: 0.75 }} />Lista</ToggleButton>
        </ToggleButtonGroup>
        {mode === 'list' && (
          <TextField
            placeholder="Szukaj osoby albo dania…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }}
          />
        )}
      </Stack>

      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && mode === 'swipe' ? (
        <Box sx={{ maxWidth: 440, mx: 'auto' }}>
          <SwipeColleagues key={date} date={date} people={data.people} meId={user.id} onOrdered={reload} />
        </Box>
      ) : data && (
        <Stack spacing={2}>
          <Card>
            <CardHeader
              title={`${dayName(date)}, ${formatDate(date)}`}
              subheader={`${people.length} ${peopleOrdered(people.length)} na piętrze ${floor}`}
            />
            <CardContent sx={{ pt: 0 }}>
              {data.holiday ? (
                <Typography color="secondary">Święto: {data.holiday} – tego dnia nie zamawiamy obiadów.</Typography>
              ) : ranking.length === 0 ? (
                <Typography color="text.secondary">Nikt z Twojego piętra nie zamówił jeszcze obiadu na ten dzień.</Typography>
              ) : (
                <>
                  <Typography variant="overline" color="text.secondary">Najczęściej zamawiane</Typography>
                  <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))' }}>
                    {ranking.slice(0, 9).map((d) => (
                      <Stack key={`${d.supplier}|${d.description}`} direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                        <Typography sx={{ fontWeight: 700, minWidth: 28, textAlign: 'right' }}>{d.count}×</Typography>
                        <Typography variant="body2">
                          {d.description}
                          <Typography component="span" variant="caption" color="text.secondary">
                            {' '}· {d.supplier}{d.category === 'soup' ? ' · zupa' : ''}
                          </Typography>
                        </Typography>
                      </Stack>
                    ))}
                  </Box>
                </>
              )}
            </CardContent>
          </Card>

          {people.length > 0 && (
            <Card sx={{ px: { xs: 1.5, sm: 0 } }}>
              <OrderPeopleList people={people} highlightUserId={user.id} />
            </Card>
          )}
        </Stack>
      )}
    </>
  );
}
