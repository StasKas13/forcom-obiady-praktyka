import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, IconButton, Stack, Table, TableBody,
  TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import PrintIcon from '@mui/icons-material/Print';
import { api } from '../../api.js';
import { Loading, PageHeader, useLoad } from '../../components/common.jsx';
import { addDays, dayName, formatDate, isWeekend, nearestWorkday } from '../../dates.js';

/** Przejście o dzień roboczy w przód / w tył (z pominięciem weekendu). */
function shiftWorkday(date, dir) {
  let d = addDays(date, dir);
  while (isWeekend(d)) d = addDays(d, dir);
  return d;
}

export default function FloorsPage() {
  const [date, setDate] = useState(nearestWorkday());
  const { data, loading, error } = useLoad(() => api(`/admin/floors?date=${date}`), [date]);

  return (
    <>
      <PageHeader title="Na piętro" subtitle="Kto na którym piętrze co dostaje – do rozdzielenia dostawy">
        <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center' }} className="no-print">
          <IconButton onClick={() => setDate(shiftWorkday(date, -1))} aria-label="poprzedni dzień"><ChevronLeftIcon /></IconButton>
          <TextField type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
          <IconButton onClick={() => setDate(shiftWorkday(date, 1))} aria-label="następny dzień"><ChevronRightIcon /></IconButton>
          <Button variant="outlined" startIcon={<PrintIcon />} onClick={() => window.print()} sx={{ ml: 1 }}>Drukuj</Button>
        </Stack>
      </PageHeader>

      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && (
        <Stack spacing={2}>
          <Card>
            <CardContent>
              <Typography variant="h6">{dayName(date)}, {formatDate(date)}</Typography>
              <Stack direction="row" spacing={1} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
                <Chip label={`Osób: ${data.totals.people}`} color="primary" />
                <Chip label={`Dań głównych: ${data.totals.mains}`} variant="outlined" />
                <Chip label={`Zup: ${data.totals.soups}`} variant="outlined" />
                {data.floors.map((f) => (
                  <Chip key={f.floor} label={`Piętro ${f.floor}: ${f.people.length}`} variant="outlined" component="a" href={`#pietro-${f.floor}`} clickable />
                ))}
              </Stack>
            </CardContent>
          </Card>

          {data.floors.length === 0 && (
            <Alert severity="info">Brak zamówień na ten dzień.</Alert>
          )}

          {data.floors.map((f) => (
            <Card key={f.floor} id={`pietro-${f.floor}`} sx={{ breakInside: 'avoid' }}>
              <CardHeader
                title={`Piętro ${f.floor}`}
                subheader={`${f.people.length} os. · ${f.mains} dań głównych · ${f.soups} zup`}
                sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', '& .MuiCardHeader-subheader': { color: 'rgba(255,255,255,0.8)' } }}
              />
              <CardContent>
                <Box sx={{ display: 'grid', gap: 0.5, gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', mb: 2 }}>
                  {f.dishes.map((d) => (
                    <Stack key={`${d.supplier}-${d.description}`} direction="row" spacing={1} sx={{ alignItems: 'baseline' }}>
                      <Typography sx={{ fontWeight: 700, minWidth: 28, textAlign: 'right' }}>{d.count}×</Typography>
                      <Typography variant="body2">
                        {d.description}
                        <Typography component="span" variant="caption" color="text.secondary"> · {d.supplier}{d.category === 'soup' ? ' · zupa' : ''}</Typography>
                      </Typography>
                    </Stack>
                  ))}
                </Box>
                <Divider />
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Nazwisko i imię</TableCell>
                        <TableCell>Pokój</TableCell>
                        <TableCell>Danie główne</TableCell>
                        <TableCell>Zupa</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {f.people.map((p, i) => (
                        <TableRow key={i}>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{p.lastName} {p.firstName}</TableCell>
                          <TableCell>{p.room}</TableCell>
                          <TableCell>{p.main ?? '—'}</TableCell>
                          <TableCell>{p.soup ?? '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              </CardContent>
            </Card>
          ))}
        </Stack>
      )}
    </>
  );
}
