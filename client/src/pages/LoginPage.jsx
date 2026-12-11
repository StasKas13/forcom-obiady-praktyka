import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel,
  MenuItem, Select, Stack, TextField, Typography,
} from '@mui/material';
import { useAuth } from '../auth.jsx';
import { ColorModeToggle } from '../colorMode.jsx';
import { useIsMobile } from '../components/common.jsx';
import { ForcomLogo } from '../components/ForcomLogo.jsx';
import { FORCOM } from '../theme.js';

const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/** "jan.kowalski@forcom.com.pl" → { firstName: "Jan", lastName: "Kowalski" } – tylko podpowiedź do poprawienia. */
function guessName(email) {
  const local = email.split('@')[0] || '';
  const parts = local.split(/[._-]+/).filter((p) => /^[a-ząćęłńóśźż]+$/i.test(p));
  return parts.length >= 2 ? { firstName: cap(parts[0]), lastName: cap(parts[parts.length - 1]) } : null;
}

function LoginForm({ onFirstLogin }) {
  const { login } = useAuth();
  const [form, setForm] = useState({ login: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(form.login, form.password);
    } catch (err) {
      setBusy(false);
      // Adres jest na liście uprawnionych, ale konta jeszcze nie ma → okno zakładania konta.
      if (err.code === 'FIRST_LOGIN') onFirstLogin(form.login.trim().toLowerCase());
      else setError(err.message);
    }
  };

  return (
    <Stack component="form" spacing={2} onSubmit={submit}>
      {error && <Alert severity="error">{error}</Alert>}
      <TextField
        label="E-mail firmowy lub login"
        size="medium"
        autoFocus
        autoComplete="username"
        value={form.login}
        onChange={(e) => setForm({ ...form, login: e.target.value })}
      />
      <TextField
        label="Hasło"
        type="password"
        size="medium"
        autoComplete="current-password"
        value={form.password}
        onChange={(e) => setForm({ ...form, password: e.target.value })}
        helperText="Logujesz się pierwszy raz? Wpisz e-mail firmowy i kliknij „Zaloguj” – poprosimy o ustawienie hasła."
      />
      <Button type="submit" variant="contained" size="large" disabled={busy || !form.login.trim()}>
        Zaloguj
      </Button>
    </Stack>
  );
}

/** Okno pierwszego logowania: e-mail już sprawdzony na liście, osoba podaje dane i ustawia hasło. */
function FirstLoginDialog({ email, onClose }) {
  const { register } = useAuth();
  const mobile = useIsMobile();
  const [form, setForm] = useState(() => ({
    firstName: '', lastName: '', floor: '', password: '', repeat: '', ...(guessName(email) ?? {}),
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const tooShort = form.password !== '' && form.password.length < 6;
  const mismatch = form.repeat !== '' && form.password !== form.repeat;
  const ready = form.firstName.trim() && form.lastName.trim() && form.floor !== ''
    && form.password.length >= 6 && form.password === form.repeat;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { repeat, ...body } = form; // eslint-disable-line no-unused-vars
      await register({ ...body, email, floor: Number(form.floor) });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs" fullScreen={mobile}
      slotProps={{ paper: { component: 'form', onSubmit: submit } }}>
      <DialogTitle>Pierwsze logowanie</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          {error
            ? <Alert severity="error">{error}</Alert>
            : <Alert severity="info">Nie masz jeszcze konta. Uzupełnij dane i ustaw hasło – później logujesz się nim razem z e-mailem.</Alert>}
          <TextField label="E-mail firmowy" value={email} slotProps={{ input: { readOnly: true } }} />
          <Stack direction="row" spacing={2}>
            <TextField label="Imię" value={form.firstName} onChange={set('firstName')} required fullWidth />
            <TextField label="Nazwisko" value={form.lastName} onChange={set('lastName')} required fullWidth />
          </Stack>
          <FormControl fullWidth required>
            <InputLabel>Piętro</InputLabel>
            <Select label="Piętro" value={form.floor} onChange={set('floor')}>
              {Array.from({ length: 50 }, (_, i) => <MenuItem key={i} value={i}>{i}</MenuItem>)}
            </Select>
          </FormControl>
          <TextField
            label="Nowe hasło"
            type="password"
            autoComplete="new-password"
            value={form.password}
            onChange={set('password')}
            autoFocus
            error={tooShort}
            helperText="Co najmniej 6 znaków"
            required
          />
          <TextField
            label="Powtórz hasło"
            type="password"
            autoComplete="new-password"
            value={form.repeat}
            onChange={set('repeat')}
            error={mismatch}
            helperText={mismatch ? 'Hasła się różnią' : ' '}
            required
          />
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose} disabled={busy}>Anuluj</Button>
        <Button type="submit" variant="contained" disabled={busy || !ready}>Załóż konto i zaloguj</Button>
      </DialogActions>
    </Dialog>
  );
}

export default function LoginPage() {
  const [firstLoginEmail, setFirstLoginEmail] = useState(null);

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default', position: 'relative' }}>
      <ColorModeToggle sx={{ position: 'absolute', top: 8, right: 8 }} />
      <Card sx={{ width: '100%', maxWidth: 440, border: 1, borderColor: 'divider' }} variant="elevation" elevation={3}>
        <Box sx={{ bgcolor: FORCOM.black, color: '#fff', px: 3, py: 3 }}>
          <ForcomLogo height={26} />
          <Typography variant="h5" sx={{ mt: 1.5, color: FORCOM.greenLight }}>Obiad</Typography>
          <Typography variant="body2" sx={{ opacity: 0.7 }}>Zamawianie obiadów dla pracowników</Typography>
        </Box>
        <CardContent sx={{ p: 3 }}>
          <LoginForm onFirstLogin={setFirstLoginEmail} />
        </CardContent>
      </Card>
      {firstLoginEmail && <FirstLoginDialog email={firstLoginEmail} onClose={() => setFirstLoginEmail(null)} />}
    </Box>
  );
}
