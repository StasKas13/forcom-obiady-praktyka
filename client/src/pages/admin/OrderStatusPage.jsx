import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControl, InputLabel, MenuItem, Select,
  Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import LockClockIcon from '@mui/icons-material/LockClock';
import LockIcon from '@mui/icons-material/Lock';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import RestoreIcon from '@mui/icons-material/Restore';
import { api } from '../../api.js';
import { useNotify } from '../../notify.jsx';
import { Loading, PageHeader, useLoad, WeekPicker } from '../../components/common.jsx';
import { addDays, dayName, formatDate, formatDateTime, nextWeekStart, nowLocal } from '../../dates.js';

function Stat({ label, value, color }) {
  return (
    <Card sx={{ flex: 1, minWidth: 150 }}>
      <CardContent>
        <Typography variant="body2" color="text.secondary">{label}</Typography>
        <Typography variant="h4" sx={{ color }}>{value}</Typography>
      </CardContent>
    </Card>
  );
}

function DeadlineCard({ week, onChanged }) {
  const notify = useNotify();
  const [value, setValue] = useState(week.deadline);
  useEffect(() => setValue(week.deadline), [week.deadline]);

  const put = async (deadline, message) => {
    try {
      await api(`/admin/weeks/${week.weekStart}`, { method: 'PUT', body: { deadline } });
      notify(message);
      onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Card>
      <CardHeader
        avatar={<LockClockIcon color="primary" />}
        title="Zamknięcie składania zamówień"
        subheader={week.deadlineIsDefault ? 'Termin domyślny (czwartek przed tygodniem, 12:00)' : 'Termin ustawiony ręcznie'}
        action={week.isOpen
          ? <Chip label="Otwarte" color="success" sx={{ mt: 1 }} />
          : <Chip label="Zamknięte" color="default" sx={{ mt: 1 }} />}
      />
      <CardContent sx={{ pt: 0 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} useFlexGap sx={{ alignItems: { sm: 'center' }, flexWrap: 'wrap' }}>
          <TextField
            type="datetime-local"
            label="Data i godzina zamknięcia"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            slotProps={{ inputLabel: { shrink: true } }}
          />
          <Button variant="contained" disabled={!value || value === week.deadline} onClick={() => put(value, 'Ustawiono termin.')}>
            Zapisz termin
          </Button>
          {week.isOpen && (
            <Button color="error" startIcon={<LockIcon />} onClick={() => put(nowLocal(), 'Zamówienia zamknięte.')}>
              Zamknij teraz
            </Button>
          )}
          {!week.deadlineIsDefault && (
            <Button startIcon={<RestoreIcon />} onClick={() => put(null, 'Przywrócono termin domyślny.')}>
              Termin domyślny
            </Button>
          )}
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
          Pracownicy mogą składać i zmieniać zamówienia do: <b>{formatDateTime(week.deadline)}</b>
        </Typography>
      </CardContent>
    </Card>
  );
}

export default function OrderStatusPage() {
  const notify = useNotify();
  const [weekStart, setWeekStart] = useState(nextWeekStart());
  const [floor, setFloor] = useState('all');
  const { data, loading, error, reload } = useLoad(() => api(`/admin/status?week=${weekStart}`), [weekStart]);

  const floors = useMemo(() => [...new Set((data?.notOrdered ?? []).map((u) => u.floor))].sort((a, b) => a - b), [data]);
  const list = (data?.notOrdered ?? []).filter((u) => floor === 'all' || u.floor === floor);

  const copyEmails = async () => {
    const emails = list.map((u) => u.email).filter(Boolean);
    try {
      await navigator.clipboard.writeText(emails.join('; '));
      notify(`Skopiowano ${emails.length} adresów – wklej je do maila z przypomnieniem.`);
    } catch {
      notify('Nie udało się skopiować do schowka.', 'error');
    }
  };

  return (
    <>
      <PageHeader title="Stan zamówień" subtitle={`Tydzień ${formatDate(weekStart)} – ${formatDate(addDays(weekStart, 4))}`}>
        <WeekPicker value={weekStart} onChange={setWeekStart} />
      </PageHeader>
      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && (
        <Stack spacing={2}>
          <DeadlineCard week={data.week} onChanged={reload} />

          <Stack direction="row" spacing={2} useFlexGap sx={{ flexWrap: 'wrap' }}>
            <Stat label="Aktywnych pracowników" value={data.totalActive} />
            <Stat label="Zamówiło" value={data.orderedCount} color="success.main" />
            <Stat label="Nie zamówiło" value={data.notOrdered.length} color="primary.main" />
          </Stack>

          <Card>
            <CardHeader title="Zamówienia w poszczególne dni" />
            <Box sx={{ overflowX: 'auto' }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Dzień</TableCell>
                    <TableCell align="right">Osób</TableCell>
                    <TableCell align="right">Dań głównych</TableCell>
                    <TableCell align="right">Zup</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {data.perDay.map((d) => (
                    <TableRow key={d.date}>
                      <TableCell>
                        {dayName(d.date)} {formatDate(d.date)}
                        {d.holiday && <Chip label={`święto: ${d.holiday}`} size="small" color="secondary" variant="outlined" sx={{ ml: 1 }} />}
                      </TableCell>
                      <TableCell align="right">{d.people}</TableCell>
                      <TableCell align="right">{d.mains}</TableCell>
                      <TableCell align="right">{d.soups}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Box>
          </Card>

          <Card>
            <CardHeader
              title={`Nie zamówiło: ${data.notOrdered.length} osób`}
              subheader="Osoby bez żadnego zamówienia w tym tygodniu"
              action={(
                <Stack direction="row" spacing={1} sx={{ mt: 1, mr: 1 }}>
                  <FormControl size="small" sx={{ minWidth: 140 }}>
                    <InputLabel>Piętro</InputLabel>
                    <Select label="Piętro" value={floor} onChange={(e) => setFloor(e.target.value)}>
                      <MenuItem value="all">Wszystkie</MenuItem>
                      {floors.map((f) => <MenuItem key={f} value={f}>Piętro {f}</MenuItem>)}
                    </Select>
                  </FormControl>
                  <Button startIcon={<ContentCopyIcon />} onClick={copyEmails} disabled={list.length === 0}>
                    Kopiuj e-maile
                  </Button>
                </Stack>
              )}
              sx={{ flexWrap: 'wrap', '& .MuiCardHeader-action': { alignSelf: 'center' } }}
            />
            <Divider />
            <CardContent>
              {list.length === 0 ? (
                <Typography color="text.secondary">Wszyscy złożyli zamówienie. 🎉</Typography>
              ) : (
                <Box sx={{ display: 'grid', gap: 1, gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))' }}>
                  {list.map((u) => (
                    <Stack key={u.id} direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                      <Chip label={u.floor} size="small" sx={{ minWidth: 36 }} />
                      <Typography variant="body2">{u.lastName} {u.firstName}</Typography>
                    </Stack>
                  ))}
                </Box>
              )}
            </CardContent>
          </Card>
        </Stack>
      )}
    </>
  );
}
