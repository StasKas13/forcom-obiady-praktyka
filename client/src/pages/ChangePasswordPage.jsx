import { useState } from 'react';
import { Button, Card, CardContent, Stack, TextField } from '@mui/material';
import { api } from '../api.js';
import { useNotify } from '../notify.jsx';
import { PageHeader } from '../components/common.jsx';

export default function ChangePasswordPage() {
  const notify = useNotify();
  const [form, setForm] = useState({ oldPassword: '', newPassword: '', repeat: '' });
  const mismatch = form.repeat !== '' && form.newPassword !== form.repeat;
  const tooShort = form.newPassword !== '' && form.newPassword.length < 6;

  const submit = async (e) => {
    e.preventDefault();
    try {
      await api('/auth/password', { method: 'POST', body: { oldPassword: form.oldPassword, newPassword: form.newPassword } });
      notify('Hasło zostało zmienione.');
      setForm({ oldPassword: '', newPassword: '', repeat: '' });
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <PageHeader title="Zmień hasło" />
      <Card sx={{ maxWidth: 420 }}>
        <CardContent>
          <Stack component="form" spacing={2} onSubmit={submit}>
            <TextField label="Obecne hasło" type="password" autoComplete="current-password" value={form.oldPassword} onChange={set('oldPassword')} />
            <TextField
              label="Nowe hasło"
              type="password"
              autoComplete="new-password"
              value={form.newPassword}
              onChange={set('newPassword')}
              error={tooShort}
              helperText={tooShort ? 'Co najmniej 6 znaków' : ' '}
            />
            <TextField
              label="Powtórz nowe hasło"
              type="password"
              autoComplete="new-password"
              value={form.repeat}
              onChange={set('repeat')}
              error={mismatch}
              helperText={mismatch ? 'Hasła się różnią' : ' '}
            />
            <Button
              type="submit"
              variant="contained"
              disabled={!form.oldPassword || !form.newPassword || mismatch || tooShort || form.repeat === ''}
            >
              Zapisz hasło
            </Button>
          </Stack>
        </CardContent>
      </Card>
    </>
  );
}
