import { useState } from 'react';
import {
  Alert, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import { api } from '../../api.js';
import { useNotify } from '../../notify.jsx';
import { ConfirmDialog, Loading, PageHeader, RowCard, useIsMobile, useLoad } from '../../components/common.jsx';

const EMPTY = { name: '', email: '', phone: '', active: true };

function SupplierDialog({ supplier, onClose, onSaved }) {
  const notify = useNotify();
  const mobile = useIsMobile();
  const [form, setForm] = useState(() => (supplier?.id
    ? { name: supplier.name, email: supplier.email ?? '', phone: supplier.phone ?? '', active: supplier.active }
    : EMPTY));
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const save = async () => {
    try {
      if (supplier?.id) await api(`/admin/suppliers/${supplier.id}`, { method: 'PUT', body: form });
      else await api('/admin/suppliers', { method: 'POST', body: form });
      notify('Zapisano dostawcę.');
      onSaved();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs" fullScreen={mobile}>
      <DialogTitle>{supplier?.id ? 'Edytuj dostawcę' : 'Dodaj dostawcę'}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Nazwa restauracji" value={form.name} onChange={set('name')} required autoFocus />
          <TextField label="Email (do zamówień)" type="email" value={form.email} onChange={set('email')} />
          <TextField label="Telefon" value={form.phone} onChange={set('phone')} />
          <FormControlLabel
            control={<Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
            label="Aktywny (dania widoczne dla pracowników)"
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Anuluj</Button>
        <Button variant="contained" onClick={save} disabled={!form.name.trim()}>Zapisz</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function SuppliersPage() {
  const notify = useNotify();
  const mobile = useIsMobile();
  const { data, loading, error, reload } = useLoad(() => api('/admin/suppliers'), []);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);

  const remove = async () => {
    try {
      await api(`/admin/suppliers/${deleting.id}`, { method: 'DELETE' });
      notify('Usunięto dostawcę.');
      reload();
    } catch (err) {
      notify(err.message, 'error');
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Dostawcy" subtitle="Restauracje, od których przychodzą maile z menu">
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})}>Dodaj dostawcę</Button>
      </PageHeader>
      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : mobile ? (
        <Stack spacing={1}>
          {data.suppliers.map((s) => (
            <RowCard
              key={s.id}
              title={s.name}
              meta={[s.email, s.phone].filter(Boolean).join(' · ') || null}
              muted={!s.active}
              actions={(
                <>
                  <IconButton onClick={() => setEditing(s)} aria-label="edytuj"><EditIcon /></IconButton>
                  <IconButton onClick={() => setDeleting(s)} aria-label="usuń"><DeleteIcon /></IconButton>
                </>
              )}
            >
              <Stack direction="row" spacing={0.5} sx={{ mt: 1 }}>
                <Chip label={`${s.itemCount} dań`} size="small" variant="outlined" />
                {!s.active && <Chip label="nieaktywny" size="small" />}
              </Stack>
            </RowCard>
          ))}
        </Stack>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Nazwa</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell>Telefon</TableCell>
                  <TableCell align="center">Dań w bazie</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell align="right">Akcje</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {data.suppliers.map((s) => (
                  <TableRow key={s.id} hover>
                    <TableCell>{s.name}</TableCell>
                    <TableCell>{s.email}</TableCell>
                    <TableCell>{s.phone}</TableCell>
                    <TableCell align="center">{s.itemCount}</TableCell>
                    <TableCell>{s.active ? <Chip label="aktywny" color="success" size="small" variant="outlined" /> : <Chip label="nieaktywny" size="small" />}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Edytuj"><IconButton size="small" onClick={() => setEditing(s)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Usuń"><IconButton size="small" onClick={() => setDeleting(s)}><DeleteIcon fontSize="small" /></IconButton></Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {data.suppliers.length === 0 && (
                  <TableRow><TableCell colSpan={6} align="center" sx={{ py: 4, color: 'text.secondary' }}>Dodaj pierwszego dostawcę</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
      {editing && (
        <SupplierDialog supplier={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Usunąć dostawcę?"
        text={deleting?.name ?? ''}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
