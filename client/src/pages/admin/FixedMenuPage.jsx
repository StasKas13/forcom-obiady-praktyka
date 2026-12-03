import { useState } from 'react';
import {
  Alert, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel,
  IconButton, InputLabel, MenuItem, Select, Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead,
  TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { api } from '../../api.js';
import { useNotify } from '../../notify.jsx';
import { ConfirmDialog, Loading, PageHeader, RowCard, useIsMobile, useLoad } from '../../components/common.jsx';
import { DAY_NAMES } from '../../dates.js';

const PARITY = { all: 'Zawsze', even: 'Parzyste', odd: 'Nieparzyste' };
const weekdayLabel = (w) => (w ? DAY_NAMES[w - 1] : 'Codziennie');

function FixedDialog({ item, suppliers, onClose, onSaved }) {
  const notify = useNotify();
  const mobile = useIsMobile();
  const [form, setForm] = useState(() => ({
    supplierId: item?.supplierId ?? suppliers[0]?.id ?? '',
    description: item?.description ?? '',
    category: item?.category ?? 'main',
    weekday: item?.weekday ?? '',
    weekParity: item?.weekParity ?? 'all',
    active: item?.active ?? true,
  }));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    try {
      const body = { ...form, weekday: form.weekday === '' ? null : form.weekday };
      if (item?.id) await api(`/admin/menu/fixed/${item.id}`, { method: 'PUT', body });
      else await api('/admin/menu/fixed', { method: 'POST', body });
      notify('Zapisano danie.');
      onSaved();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={mobile}>
      <DialogTitle>{item?.id ? 'Edytuj danie stałe' : 'Nowe danie stałe'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Opis" value={form.description} onChange={set('description')} required autoFocus multiline />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Dostawca</InputLabel>
              <Select label="Dostawca" value={form.supplierId} onChange={set('supplierId')}>
                {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl fullWidth size="small">
              <InputLabel>Rodzaj</InputLabel>
              <Select label="Rodzaj" value={form.category} onChange={set('category')}>
                <MenuItem value="main">Danie główne</MenuItem>
                <MenuItem value="soup">Zupa</MenuItem>
              </Select>
            </FormControl>
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Dzień tygodnia</InputLabel>
              <Select label="Dzień tygodnia" value={form.weekday} onChange={set('weekday')}>
                <MenuItem value="">Codziennie</MenuItem>
                {[1, 2, 3, 4, 5].map((d) => <MenuItem key={d} value={d}>{DAY_NAMES[d - 1]}</MenuItem>)}
              </Select>
            </FormControl>
            <FormControl fullWidth size="small">
              <InputLabel>Tygodnie</InputLabel>
              <Select label="Tygodnie" value={form.weekParity} onChange={set('weekParity')}>
                {Object.entries(PARITY).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
              </Select>
            </FormControl>
          </Stack>
          <FormControlLabel
            control={<Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
            label="Aktywne"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Anuluj</Button>
        <Button variant="contained" onClick={save} disabled={!form.description.trim() || !form.supplierId}>Zapisz</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function FixedMenuPage() {
  const notify = useNotify();
  const mobile = useIsMobile();
  const { data, loading, error, reload } = useLoad(async () => {
    const [items, suppliers] = await Promise.all([api('/admin/menu/fixed'), api('/admin/suppliers')]);
    return { items: items.items, suppliers: suppliers.suppliers };
  }, []);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const remove = async () => {
    try {
      const r = await api(`/admin/menu/fixed/${deleting.id}`, { method: 'DELETE' });
      notify(r.deactivated ? 'Danie ma zamówienia – zostało tylko wyłączone.' : 'Usunięto danie.');
      reload();
    } catch (err) {
      notify(err.message, 'error');
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Stałe menu" subtitle="Dania dostępne niezależnie od tygodniowego maila">
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})} disabled={!data?.suppliers.length}>
          Dodaj danie
        </Button>
      </PageHeader>
      {error && <Alert severity="error">{error.message}</Alert>}
      {data && data.suppliers.length === 0 && <Alert severity="info" sx={{ mb: 2 }}>Najpierw dodaj dostawcę.</Alert>}
      {loading && !data ? <Loading /> : data && mobile ? (
        <Stack spacing={1}>
          {data.items.map((m) => (
            <RowCard
              key={m.id}
              title={m.description}
              meta={`${m.supplier} · ${m.category === 'soup' ? 'zupa' : 'danie główne'}`}
              muted={!m.active}
              actions={(
                <>
                  <IconButton onClick={() => setEditing(m)} aria-label="edytuj"><EditIcon /></IconButton>
                  <IconButton onClick={() => setDeleting(m)} aria-label="usuń"><DeleteIcon /></IconButton>
                </>
              )}
            >
              <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
                <Chip label={weekdayLabel(m.weekday)} size="small" variant="outlined" />
                <Chip label={`tygodnie: ${PARITY[m.weekParity].toLowerCase()}`} size="small" variant="outlined" />
                {!m.active && <Chip label="wyłączone" size="small" />}
              </Stack>
            </RowCard>
          ))}
          {data.items.length === 0 && <Typography color="text.secondary" align="center" sx={{ py: 4 }}>Brak dań stałych</Typography>}
        </Stack>
      ) : data && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Lp.</TableCell>
                  <TableCell>Dostawca</TableCell>
                  <TableCell>Opis</TableCell>
                  <TableCell>Rodzaj</TableCell>
                  <TableCell>Dzień tygodnia</TableCell>
                  <TableCell>Tygodnie</TableCell>
                  <TableCell align="right">Akcje</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.items.map((m, i) => (
                  <TableRow key={m.id} hover sx={{ opacity: m.active ? 1 : 0.5 }}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>{m.supplier}</TableCell>
                    <TableCell>
                      {m.description}
                      {!m.active && <Chip label="wyłączone" size="small" sx={{ ml: 1 }} />}
                    </TableCell>
                    <TableCell>{m.category === 'soup' ? 'Zupa' : 'Danie główne'}</TableCell>
                    <TableCell>{weekdayLabel(m.weekday)}</TableCell>
                    <TableCell>{PARITY[m.weekParity]}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Edytuj"><IconButton size="small" onClick={() => setEditing(m)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Usuń"><IconButton size="small" onClick={() => setDeleting(m)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {data.items.length === 0 && (
                  <TableRow><TableCell colSpan={7} align="center" sx={{ py: 4, color: 'text.secondary' }}>Brak dań stałych</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
      {editing && (
        <FixedDialog
          item={editing}
          suppliers={data.suppliers}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); reload(); }}
        />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Usunąć danie?"
        text={deleting?.description ?? ''}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
