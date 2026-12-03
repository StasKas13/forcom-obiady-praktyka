import { useMemo, useState } from 'react';
import {
  Alert, Box, Card, CardContent, CardHeader, Chip, IconButton, InputAdornment, Stack, Table, TableBody, TableCell,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import SearchIcon from '@mui/icons-material/Search';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Loading, PageHeader, useLoad } from '../components/common.jsx';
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
  const { data, loading, error } = useLoad(() => api(`/orders/day?date=${date}`), [date]);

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

      <TextField
        placeholder="Szukaj osoby albo dania…"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        sx={{ mb: 2 }}
        slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }}
      />

      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && (
        <Stack spacing={2}>
          <Card>
            <CardHeader
              title={`${dayName(date)}, ${formatDate(date)}`}
              subheader={`${people.length} ${peopleOrdered(people.length)} na piętrze ${floor}`}
            />
            <CardContent sx={{ pt: 0 }}>
              {ranking.length === 0 ? (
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
            <Card>
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Nazwisko i imię</TableCell>
                      <TableCell>Danie główne</TableCell>
                      <TableCell>Zupa</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {people.map((p) => {
                      const me = p.userId === user.id;
                      return (
                        <TableRow key={p.userId} hover selected={me}>
                          <TableCell sx={{ whiteSpace: 'nowrap', fontWeight: me ? 600 : undefined }}>
                            {p.lastName} {p.firstName}
                            {me && <Chip label="Ty" size="small" color="primary" sx={{ ml: 1, height: 20 }} />}
                          </TableCell>
                          <TableCell>{p.main ?? '—'}</TableCell>
                          <TableCell>{p.soup ?? '—'}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Box>
            </Card>
          )}
        </Stack>
      )}
    </>
  );
}
