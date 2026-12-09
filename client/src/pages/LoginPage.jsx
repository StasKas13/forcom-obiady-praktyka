import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, FormControl, InputLabel, MenuItem, Select, Stack, Tab, Tabs,
  TextField, Typography,
} from '@mui/material';
import { useAuth } from '../auth.jsx';
import { ColorModeToggle } from '../colorMode.jsx';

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
      if (err.code === 'FIRST_LOGIN') onFirstLogin(form.login.trim());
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
        helperText="Logujesz się pierwszy raz? Wpisz sam e-mail i kliknij „Zaloguj” albo wybierz zakładkę obok."
      />
      <Button type="submit" variant="contained" size="large" disabled={busy || !form.login}>
        Zaloguj
      </Button>
    </Stack>
  );
}

function RegisterForm({ initialEmail, info }) {
  const { register } = useAuth();
  const [form, setForm] = useState(() => ({
    email: initialEmail, firstName: '', lastName: '', floor: '', room: '', password: '', repeat: '',
    ...(guessName(initialEmail) ?? {}),
  }));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const fillNameFromEmail = () => {
    const guess = guessName(form.email);
    if (guess && !form.firstName && !form.lastName) setForm((f) => ({ ...f, ...guess }));
  };

  const tooShort = form.password !== '' && form.password.length < 6;
  const mismatch = form.repeat !== '' && form.password !== form.repeat;
  const ready = form.email && form.firstName.trim() && form.lastName.trim() && form.floor !== ''
    && form.password.length >= 6 && form.password === form.repeat;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { repeat, ...body } = form; // eslint-disable-line no-unused-vars
      await register({ ...body, floor: Number(form.floor) });
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Stack component="form" spacing={2} onSubmit={submit}>
      {info && !error && <Alert severity="info">{info}</Alert>}
      {error && <Alert severity="error">{error}</Alert>}
      <TextField
        label="E-mail firmowy"
        type="email"
        autoComplete="username"
        value={form.email}
        onChange={set('email')}
        onBlur={fillNameFromEmail}
        autoFocus={!initialEmail}
        required
      />
      <Stack direction="row" spacing={2}>
        <TextField label="Imię" value={form.firstName} onChange={set('firstName')} required fullWidth />
        <TextField label="Nazwisko" value={form.lastName} onChange={set('lastName')} required fullWidth />
      </Stack>
      <Stack direction="row" spacing={2}>
        <FormControl fullWidth size="small" required>
          <InputLabel>Piętro</InputLabel>
          <Select label="Piętro" value={form.floor} onChange={set('floor')}>
            {Array.from({ length: 50 }, (_, i) => <MenuItem key={i} value={i}>{i}</MenuItem>)}
          </Select>
        </FormControl>
        <TextField label="Pokój" value={form.room} onChange={set('room')} fullWidth />
      </Stack>
      <TextField
        label="Nowe hasło"
        type="password"
        autoComplete="new-password"
        value={form.password}
        onChange={set('password')}
        autoFocus={!!initialEmail}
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
      <Button type="submit" variant="contained" size="large" disabled={busy || !ready}>
        Załóż konto i zaloguj
      </Button>
      <Typography variant="caption" color="text.secondary">
        Konto mogą założyć tylko osoby z firmowej listy adresów. Jeśli Twojego adresu na niej nie ma, napisz do administratora.
      </Typography>
    </Stack>
  );
}

export default function LoginPage() {
  const [tab, setTab] = useState('login');
  const [registerEmail, setRegisterEmail] = useState('');
  const [registerInfo, setRegisterInfo] = useState('');
  const [registerKey, setRegisterKey] = useState(0);

  const openRegister = (email, info = '') => {
    setRegisterEmail(email);
    setRegisterInfo(info);
    setRegisterKey((k) => k + 1); // nowy formularz z wypełnionym e-mailem
    setTab('register');
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default', position: 'relative' }}>
      <ColorModeToggle sx={{ position: 'absolute', top: 12, right: 12, color: 'text.secondary' }} />
      <Card sx={{ width: '100%', maxWidth: 440 }} variant="elevation" elevation={3}>
        <Box sx={{ bgcolor: '#a51c24', color: '#fff', px: 3, py: 2.5 }}>
          <Typography variant="h4" sx={{ fontFamily: 'Georgia, serif', lineHeight: 1 }}>forcom</Typography>
          <Typography sx={{ fontStyle: 'italic', opacity: 0.9 }}>Obiad</Typography>
        </Box>
        <Tabs value={tab} onChange={(e, v) => (v === 'register' ? openRegister('') : setTab(v))} variant="fullWidth">
          <Tab value="login" label="Zaloguj się" />
          <Tab value="register" label="Pierwsze logowanie" />
        </Tabs>
        <CardContent sx={{ p: 3 }}>
          {tab === 'login'
            ? <LoginForm onFirstLogin={(email) => openRegister(email, 'To Twoje pierwsze logowanie. Uzupełnij dane i ustaw hasło.')} />
            : <RegisterForm key={registerKey} initialEmail={registerEmail} info={registerInfo} />}
        </CardContent>
      </Card>
    </Box>
  );
}
