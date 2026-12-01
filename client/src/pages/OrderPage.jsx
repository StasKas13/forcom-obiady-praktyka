import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControlLabel, Paper,
  Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useNotify } from '../notify.jsx';
import { Loading, PageHeader, useLoad, WeekPicker } from '../components/common.jsx';
import { dayName, formatDate, formatDateTime, nextWeekStart } from '../dates.js';

function groupBySupplier(items) {
  const groups = [];
  for (const item of items) {
    let g = groups.find((x) => x.supplier === item.supplier);
    if (!g) groups.push((g = { supplier: item.supplier, items: [] }));
    g.items.push(item);
  }
  return groups;
}

function DishOptions({ items, showSupplier, disabled }) {
  return groupBySupplier(items).map((g) => (
    <Box key={g.supplier} sx={{ mb: 0.5 }}>
      {showSupplier && (
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1, ml: 0.5 }}>
          {g.supplier}
        </Typography>
      )}
      {g.items.map((item) => (
        <FormControlLabel
          key={item.id}
          value={String(item.id)}
          control={<Radio size="small" />}
          disabled={disabled}
          sx={{ alignItems: 'flex-start', mr: 0, '& .MuiRadio-root': { pt: 0.5 } }}
          label={(
            <Box sx={{ pt: 0.6 }}>
              {item.description}
              {item.fixed && <Chip label="stałe" size="small" variant="outlined" sx={{ ml: 1, height: 20 }} />}
            </Box>
          )}
        />
      ))}
    </Box>
  ));
}

function DayCard({ day, value, onChange, disabled }) {
  const hasMenu = day.mains.length > 0 || day.soups.length > 0;
  const suppliers = new Set([...day.mains, ...day.soups].map((i) => i.supplier));
  const summary = value.mainId && value.soupId ? 'Danie + zupa' : value.mainId ? 'Danie' : value.soupId ? 'Zupa' : null;

  return (
    <Card sx={{ display: 'flex', flexDirection: 'column', borderColor: summary ? 'primary.main' : undefined }}>
      <CardHeader
        title={dayName(day.date)}
        subheader={formatDate(day.date)}
        action={summary && <Chip label={summary} color="primary" size="small" sx={{ mt: 1 }} />}
        sx={{ pb: 0 }}
      />
      <CardContent sx={{ flexGrow: 1 }}>
        {!hasMenu ? (
          <Typography color="text.secondary">Brak menu na ten dzień.</Typography>
        ) : (
          <>
            <Typography variant="overline" color="text.secondary">Danie główne</Typography>
            <RadioGroup
              value={value.mainId ? String(value.mainId) : ''}
              onChange={(e) => onChange({ ...value, mainId: e.target.value ? Number(e.target.value) : null })}
            >
              <FormControlLabel value="" control={<Radio size="small" />} label="Bez dania głównego" disabled={disabled} />
              <DishOptions items={day.mains} showSupplier={suppliers.size > 1} disabled={disabled} />
            </RadioGroup>
            <Divider sx={{ my: 1.5 }} />
            <Typography variant="overline" color="text.secondary">Zupa</Typography>
            {day.soups.length === 0 ? (
              <Typography variant="body2" color="text.secondary">Brak zupy w tym dniu.</Typography>
            ) : (
              <RadioGroup
                value={value.soupId ? String(value.soupId) : ''}
                onChange={(e) => onChange({ ...value, soupId: e.target.value ? Number(e.target.value) : null })}
              >
                <FormControlLabel value="" control={<Radio size="small" />} label="Bez zupy" disabled={disabled} />
                <DishOptions items={day.soups} showSupplier={suppliers.size > 1} disabled={disabled} />
              </RadioGroup>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function OrderPage() {
  const { user, isAdmin } = useAuth();
  const notify = useNotify();
  const [weekStart, setWeekStart] = useState(nextWeekStart());
  const [forUser, setForUser] = useState(null); // admin: zamówienie w imieniu innej osoby
  const [selection, setSelection] = useState({});
  const [saving, setSaving] = useState(false);

  const userId = forUser && forUser.id !== user.id ? forUser.id : null;
  const { data, loading, error, reload } = useLoad(async () => {
    const q = userId ? `&userId=${userId}` : '';
    const [menu, orders] = await Promise.all([api(`/menu?week=${weekStart}`), api(`/orders?week=${weekStart}${q}`)]);
    return { menu, orders };
  }, [weekStart, userId]);

  const users = useLoad(async () => (isAdmin ? (await api('/admin/users')).users : []), [isAdmin]);

  useEffect(() => {
    if (data) setSelection(data.orders.orders);
  }, [data]);

  const dirty = useMemo(() => {
    if (!data) return false;
    return data.menu.days.some(({ date }) => {
      const a = selection[date] ?? {};
      const b = data.orders.orders[date] ?? {};
      return (a.mainId ?? null) !== (b.mainId ?? null) || (a.soupId ?? null) !== (b.soupId ?? null);
    });
  }, [data, selection]);

  const save = async () => {
    setSaving(true);
    try {
      const days = {};
      for (const { date } of data.menu.days) {
        const s = selection[date] ?? {};
        days[date] = { mainId: s.mainId ?? null, soupId: s.soupId ?? null };
      }
      await api('/orders', { method: 'PUT', body: { weekStart, userId, days } });
      notify('Zamówienie zapisane.');
      reload();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const week = data?.menu.week;
  const canEdit = data?.orders.canEdit;
  const orderedDays = data ? data.menu.days.filter(({ date }) => selection[date]?.mainId || selection[date]?.soupId).length : 0;

  return (
    <Box sx={{ pb: 10 }}>
      <PageHeader title="Zamów obiad" subtitle="Na każdy dzień: jedno danie główne, zupa albo danie + zupa.">
        <WeekPicker value={weekStart} onChange={setWeekStart} />
      </PageHeader>

      {isAdmin && (
        <Autocomplete
          sx={{ maxWidth: 420, mb: 2 }}
          options={users.data ?? []}
          value={forUser}
          onChange={(e, v) => setForUser(v)}
          getOptionLabel={(u) => `${u.lastName} ${u.firstName} (piętro ${u.floor})`}
          isOptionEqualToValue={(a, b) => a.id === b.id}
          renderInput={(params) => <TextField {...params} label="Zamawiasz dla (puste = dla siebie)" />}
        />
      )}

      {error && <Alert severity="error" sx={{ mb: 2 }}>{error.message}</Alert>}
      {loading && !data ? <Loading /> : data && (
        <>
          {week.isOpen ? (
            <Alert severity="info" sx={{ mb: 2 }}>
              Zamówienia na ten tydzień przyjmowane są do: <b>{formatDateTime(week.deadline)}</b>
            </Alert>
          ) : (
            <Alert severity={canEdit ? 'warning' : 'error'} sx={{ mb: 2 }}>
              Zamówienia na ten tydzień zostały zamknięte ({formatDateTime(week.deadline)}).
              {canEdit && ' Jako administrator nadal możesz je zmieniać.'}
            </Alert>
          )}

          <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))' }}>
            {data.menu.days.map((day) => (
              <DayCard
                key={day.date}
                day={day}
                disabled={!canEdit}
                value={selection[day.date] ?? {}}
                onChange={(v) => setSelection({ ...selection, [day.date]: v })}
              />
            ))}
          </Box>

          {canEdit && (
            <Paper
              elevation={6}
              className="no-print"
              sx={{
                position: 'fixed', bottom: 16, left: { xs: 16, md: 276 }, right: 16, px: 2, py: 1.5,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, zIndex: 10,
              }}
            >
              <Stack>
                <Typography variant="body2">
                  {forUser && userId ? `${forUser.firstName} ${forUser.lastName}: ` : ''}
                  <Box component="span" sx={{ whiteSpace: 'nowrap' }}>zamówione dni: <b>{orderedDays}&nbsp;/&nbsp;5</b></Box>
                </Typography>
                {dirty && <Typography variant="caption" color="warning.main">Masz niezapisane zmiany</Typography>}
              </Stack>
              <Button
                variant="contained"
                startIcon={<SaveIcon />}
                onClick={save}
                disabled={!dirty || saving}
                sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
              >
                Zapisz<Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>&nbsp;zamówienie</Box>
              </Button>
            </Paper>
          )}
        </>
      )}
    </Box>
  );
}
