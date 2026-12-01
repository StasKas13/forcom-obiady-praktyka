import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '../auth.jsx';

export default function LoginPage() {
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
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 2, bgcolor: 'background.default' }}>
      <Card sx={{ width: '100%', maxWidth: 380 }} variant="elevation" elevation={3}>
        <Box sx={{ bgcolor: 'primary.main', color: 'primary.contrastText', px: 3, py: 2.5 }}>
          <Typography variant="h4" sx={{ fontFamily: 'Georgia, serif', lineHeight: 1 }}>forcom</Typography>
          <Typography sx={{ fontStyle: 'italic', opacity: 0.9 }}>Obiad</Typography>
        </Box>
        <CardContent sx={{ p: 3 }}>
          <Stack component="form" spacing={2} onSubmit={submit}>
            {error && <Alert severity="error">{error}</Alert>}
            <TextField
              label="Login"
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
            />
            <Button type="submit" variant="contained" size="large" disabled={busy || !form.login || !form.password}>
              Zaloguj
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
