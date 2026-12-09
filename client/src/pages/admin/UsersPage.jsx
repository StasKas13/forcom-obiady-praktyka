import { useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel,
  IconButton, InputAdornment, InputLabel, MenuItem, Radio, RadioGroup, Select, Stack, Switch, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/PersonAdd';
import EditIcon from '@mui/icons-material/Edit';
import DeleteIcon from '@mui/icons-material/Delete';
import SearchIcon from '@mui/icons-material/Search';
import { api } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { useNotify } from '../../notify.jsx';
import { ConfirmDialog, Loading, PageHeader, RowCard, useIsMobile, useLoad } from '../../components/common.jsx';
import ImportEmailsDialog from '../../components/ImportEmailsDialog.jsx';
import UploadFileIcon from '@mui/icons-material/UploadFile';

const EMPTY = { login: '', firstName: '', lastName: '', email: '', floor: 0, room: '', role: 'user', active: true, password: '', repeat: '' };

function UserDialog({ user, onClose, onSaved }) {
  const notify = useNotify();
  const mobile = useIsMobile();
  const isNew = !user?.id;
  const [form, setForm] = useState(() => (isNew
    ? EMPTY
    : { ...EMPTY, ...user, email: user.email ?? '', room: user.room ?? '', password: '', repeat: '' }));

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const mismatch = form.password !== form.repeat;

  const save = async () => {
    try {
      const body = { ...form, floor: Number(form.floor) };
      delete body.repeat;
      if (isNew) await api('/admin/users', { method: 'POST', body });
      else await api(`/admin/users/${user.id}`, { method: 'PUT', body });
      notify(isNew ? 'Dodano użytkownika.' : 'Zapisano zmiany.');
      onSaved();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm" fullScreen={mobile}>
      <DialogTitle>{isNew ? 'Dodaj użytkownika' : `Edytuj: ${user.firstName} ${user.lastName}`}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Login" value={form.login} onChange={set('login')} required />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField label="Imię" value={form.firstName} onChange={set('firstName')} required fullWidth />
            <TextField label="Nazwisko" value={form.lastName} onChange={set('lastName')} required fullWidth />
          </Stack>
          <TextField label="Email" type="email" value={form.email} onChange={set('email')} />
          <Stack direction="row" spacing={2}>
            <FormControl fullWidth size="small" required>
              <InputLabel>Piętro</InputLabel>
              <Select label="Piętro" value={form.floor} onChange={set('floor')}>
                {Array.from({ length: 50 }, (_, i) => <MenuItem key={i} value={i}>{i}</MenuItem>)}
              </Select>
            </FormControl>
            <TextField label="Numer pokoju" value={form.room} onChange={set('room')} fullWidth />
          </Stack>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
            <TextField
              label={isNew ? 'Hasło' : 'Nowe hasło (opcjonalnie)'}
              type="password"
              autoComplete="new-password"
              value={form.password}
              onChange={set('password')}
              required={isNew}
              fullWidth
              helperText="Min. 6 znaków"
            />
            <TextField
              label="Powtórz hasło"
              type="password"
              autoComplete="new-password"
              value={form.repeat}
              onChange={set('repeat')}
              error={mismatch && form.repeat !== ''}
              helperText={mismatch && form.repeat !== '' ? 'Hasła się różnią' : ' '}
              fullWidth
            />
          </Stack>
          <Stack direction="row" spacing={3} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
            <Typography variant="body2" color="text.secondary">Typ użytkownika:</Typography>
            <RadioGroup row value={form.role} onChange={set('role')}>
              <FormControlLabel value="user" control={<Radio />} label="zwykły" />
              <FormControlLabel value="admin" control={<Radio />} label="admin" />
            </RadioGroup>
            <FormControlLabel
              control={<Switch checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />}
              label="Aktywny"
            />
          </Stack>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Anuluj</Button>
        <Button
          variant="contained"
          onClick={save}
          disabled={!form.login || !form.firstName || !form.lastName || mismatch || (isNew && !form.password)}
        >
          Zapisz
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default function UsersPage() {
  const notify = useNotify();
  const { user: me } = useAuth();
  const mobile = useIsMobile();
  const { data, loading, error, reload } = useLoad(() => api('/admin/users'), []);
  const allowed = useLoad(() => api('/admin/users/allowed-emails'), []);
  const [floor, setFloor] = useState('all');
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [importing, setImporting] = useState(false);

  const users = data?.users ?? [];
  const floors = useMemo(() => [...new Set(users.map((u) => u.floor))].sort((a, b) => a - b), [users]);
  const filtered = users.filter((u) => {
    if (!showInactive && !u.active) return false;
    if (floor !== 'all' && u.floor !== floor) return false;
    const q = search.trim().toLowerCase();
    return !q || `${u.login} ${u.firstName} ${u.lastName} ${u.email ?? ''} ${u.room ?? ''}`.toLowerCase().includes(q);
  });

  const remove = async () => {
    try {
      const r = await api(`/admin/users/${deleting.id}`, { method: 'DELETE' });
      notify(r.deactivated ? 'Użytkownik ma historię zamówień – został dezaktywowany.' : 'Usunięto użytkownika.');
      reload();
    } catch (err) {
      notify(err.message, 'error');
    }
    setDeleting(null);
  };

  return (
    <>
      <PageHeader title="Użytkownicy" subtitle={`${users.filter((u) => u.active).length} aktywnych osób`}>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => setEditing({})}>Dodaj użytkownika</Button>
      </PageHeader>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2, alignItems: { sm: 'center' } }}>
        <TextField
          placeholder="Szukaj…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          slotProps={{ input: { startAdornment: <InputAdornment position="start"><SearchIcon /></InputAdornment> } }}
        />
        <FormControl size="small" sx={{ minWidth: 160 }}>
          <InputLabel>Piętro</InputLabel>
          <Select label="Piętro" value={floor} onChange={(e) => setFloor(e.target.value)}>
            <MenuItem value="all">Wszystkie piętra</MenuItem>
            {floors.map((f) => <MenuItem key={f} value={f}>Piętro {f}</MenuItem>)}
          </Select>
        </FormControl>
        <FormControlLabel
          control={<Switch checked={showInactive} onChange={(e) => setShowInactive(e.target.checked)} />}
          label="Pokaż nieaktywnych"
        />
      </Stack>

      {allowed.data && (
        <Alert severity="info" sx={{ mb: 2, '& .MuiAlert-message': { overflow: 'visible', minWidth: 0 } }}>
          <Typography variant="body2">
            Samodzielnie konto może założyć <b>{allowed.data.count}</b> {allowed.data.count === 1 ? 'adres' : 'adresów'} z pliku{' '}
            <Box component="code" sx={{ wordBreak: 'break-all' }}>{allowed.data.file}</Box> (jeden e-mail w linii, zmiany działają od razu). Nowe konta mają typ „zwykły”.
          </Typography>
          {allowed.data.withoutAccount.length > 0 && (
            <Typography variant="body2" sx={{ mt: 0.5 }}>
              Jeszcze bez konta ({allowed.data.withoutAccount.length}): {allowed.data.withoutAccount.join(', ')}
            </Typography>
          )}
          <Button size="small" variant="outlined" startIcon={<UploadFileIcon />} onClick={() => setImporting(true)} sx={{ mt: 1 }}>
            Importuj listę z pliku .txt
          </Button>
        </Alert>
      )}
      {importing && (
        <ImportEmailsDialog
          onClose={() => setImporting(false)}
          onImported={() => { setImporting(false); allowed.reload(); }}
        />
      )}
      {error && <Alert severity="error">{error.message}</Alert>}
      {loading && !data ? <Loading /> : mobile ? (
        <Stack spacing={1}>
          {filtered.map((u) => (
            <RowCard
              key={u.id}
              title={`${u.lastName} ${u.firstName}`}
              meta={u.email || u.login}
              muted={!u.active}
              actions={(
                <>
                  <IconButton onClick={() => setEditing(u)} aria-label="edytuj"><EditIcon /></IconButton>
                  <IconButton disabled={u.id === me.id} onClick={() => setDeleting(u)} aria-label="usuń"><DeleteIcon /></IconButton>
                </>
              )}
            >
              <Stack direction="row" spacing={0.5} useFlexGap sx={{ mt: 1, flexWrap: 'wrap' }}>
                <Chip label={`Piętro ${u.floor}`} size="small" />
                {u.room && <Chip label={`pok. ${u.room}`} size="small" variant="outlined" />}
                {u.role === 'admin' && <Chip label="admin" size="small" color="primary" />}
                {!u.active && <Chip label="nieaktywny" size="small" />}
              </Stack>
            </RowCard>
          ))}
          {filtered.length === 0 && <Typography color="text.secondary" align="center" sx={{ py: 4 }}>Brak użytkowników</Typography>}
        </Stack>
      ) : (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Lp.</TableCell>
                  <TableCell>Login</TableCell>
                  <TableCell>Imię</TableCell>
                  <TableCell>Nazwisko</TableCell>
                  <TableCell>Email</TableCell>
                  <TableCell align="center">Piętro</TableCell>
                  <TableCell align="center">Pokój</TableCell>
                  <TableCell>Typ</TableCell>
                  <TableCell align="right">Akcje</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((u, i) => (
                  <TableRow key={u.id} hover sx={{ opacity: u.active ? 1 : 0.5 }}>
                    <TableCell>{i + 1}</TableCell>
                    <TableCell>{u.login}</TableCell>
                    <TableCell>{u.firstName}</TableCell>
                    <TableCell>{u.lastName}</TableCell>
                    <TableCell>{u.email || <Typography variant="body2" color="text.disabled">brak</Typography>}</TableCell>
                    <TableCell align="center"><Chip label={u.floor} size="small" /></TableCell>
                    <TableCell align="center">{u.room}</TableCell>
                    <TableCell>
                      {u.role === 'admin' ? <Chip label="admin" size="small" color="primary" /> : 'user'}
                      {!u.active && <Chip label="nieaktywny" size="small" sx={{ ml: 0.5 }} />}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Tooltip title="Edytuj"><IconButton size="small" onClick={() => setEditing(u)}><EditIcon fontSize="small" /></IconButton></Tooltip>
                      <Tooltip title="Usuń">
                        <span>
                          <IconButton size="small" disabled={u.id === me.id} onClick={() => setDeleting(u)}>
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </TableCell>
                  </TableRow>
                ))}
                {filtered.length === 0 && (
                  <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>Brak użytkowników</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {editing && (
        <UserDialog user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
      )}
      <ConfirmDialog
        open={!!deleting}
        title="Usunąć użytkownika?"
        text={deleting ? `${deleting.firstName} ${deleting.lastName} (${deleting.login}). Jeśli ma historię zamówień, konto zostanie tylko dezaktywowane.` : ''}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </>
  );
}
