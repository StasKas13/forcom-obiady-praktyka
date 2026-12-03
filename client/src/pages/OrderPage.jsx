import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, CardHeader, Chip, Divider, FormControlLabel, Paper,
  Radio, RadioGroup, Stack, Tab, Tabs, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import StyleIcon from '@mui/icons-material/Style';
import ViewListIcon from '@mui/icons-material/ViewList';
import SwipeOrder from '../components/SwipeOrder.jsx';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import VolunteerActivismIcon from '@mui/icons-material/VolunteerActivism';
import NoMealsIcon from '@mui/icons-material/NoMeals';
import CelebrationIcon from '@mui/icons-material/Celebration';
import { api } from '../api.js';
import { useAuth } from '../auth.jsx';
import { useNotify } from '../notify.jsx';
import { useGiveaways } from '../giveaways.jsx';
import { Loading, PageHeader, useIsMobile, useLoad, WeekPicker } from '../components/common.jsx';
import { dayName, formatDate, formatDateTime, formatShort, nextWeekStart, today } from '../dates.js';

const SHORT_DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt'];
const MODE_KEY = 'obiady.trybZamawiania';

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

/** Pod kartą dnia (po terminie, dziś i później): „Nie zjem – oddaję” albo status oddanego obiadu. */
function GiveawayFooter({ date }) {
  const notify = useNotify();
  const { data, refresh } = useGiveaways();
  const [busy, setBusy] = useState(false);
  const mine = data?.mine.find((g) => g.date === date);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      await fn();
      notify(okMsg);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
      refresh();
    }
  };

  if (mine?.status === 'claimed') {
    return (
      <Alert severity="success" icon={<VolunteerActivismIcon />} sx={{ mx: 2, mb: 2 }}>
        Oddany – zaklepał(a) <b>{mine.claimer.firstName} {mine.claimer.lastName}</b> (piętro {mine.claimer.floor}).
      </Alert>
    );
  }
  if (mine) {
    return (
      <Alert
        severity="warning"
        sx={{ mx: 2, mb: 2 }}
        action={(
          <Button color="inherit" size="small" disabled={busy} onClick={() => run(() => api(`/giveaways/${mine.id}`, { method: 'DELETE' }), 'W porządku – obiad zostaje Twój.')}>
            Jednak jem
          </Button>
        )}
      >
        Oddajesz ten obiad – czeka, aż ktoś go zaklepie.
      </Alert>
    );
  }
  return (
    <Box sx={{ px: 2, pb: 2 }}>
      <Button
        fullWidth
        variant="outlined"
        color="warning"
        startIcon={<VolunteerActivismIcon />}
        disabled={busy}
        onClick={() => run(() => api('/giveaways', { method: 'POST', body: { date } }), 'Gotowe – inni dostali powiadomienie, że obiad jest do wzięcia.')}
      >
        Nie zjem – oddaję
      </Button>
    </Box>
  );
}

function DayCard({ day, value, onChange, disabled, footer = null }) {
  if (day.holiday) return <HolidayCard day={day} />;
  return <MenuDayCard day={day} value={value} onChange={onChange} disabled={disabled} footer={footer} />;
}

/** Święto państwowe – tego dnia nie zamawiamy (serwer też tego pilnuje). */
function HolidayCard({ day }) {
  return (
    <Card sx={{ display: 'flex', flexDirection: 'column', bgcolor: 'action.hover' }}>
      <CardHeader title={dayName(day.date)} subheader={formatDate(day.date)} sx={{ pb: 0 }}
        action={<Chip label="święto" size="small" color="secondary" sx={{ mt: 1 }} />} />
      <CardContent>
        <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <CelebrationIcon color="secondary" sx={{ fontSize: 36 }} />
          <Box>
            <Typography sx={{ fontWeight: 600 }}>{day.holiday}</Typography>
            <Typography variant="body2" color="text.secondary">Dzień wolny – tego dnia nie zamawiamy obiadów.</Typography>
          </Box>
        </Stack>
      </CardContent>
    </Card>
  );
}

function MenuDayCard({ day, value, onChange, disabled, footer }) {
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
        {/* Przed terminem: „nie jem” = usunięcie zamówienia na ten dzień (po zapisie). */}
        {!disabled && summary && (
          <Button
            fullWidth
            color="error"
            startIcon={<NoMealsIcon />}
            onClick={() => onChange({ mainId: null, soupId: null })}
            sx={{ mt: 1.5 }}
          >
            Nie jem tego dnia
          </Button>
        )}
      </CardContent>
      {footer}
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
  const mobile = useIsMobile();
  // Tryb „Karty” (przesuwanie jak w Tinderze) albo „Lista”; zapamiętany w przeglądarce, domyślnie karty na telefonie.
  const [mode, setMode] = useState(() => {
    try { return localStorage.getItem(MODE_KEY) || (mobile ? 'swipe' : 'list'); } catch { return mobile ? 'swipe' : 'list'; }
  });
  const changeMode = (m) => {
    setMode(m);
    try { localStorage.setItem(MODE_KEY, m); } catch { /* prywatne okno – trudno */ }
  };
  const [dayIndex, setDayIndex] = useState(0); // telefon: który dzień jest pokazany
  useEffect(() => setDayIndex(0), [weekStart]);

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
  // „Nie zjem – oddaję”: tylko własne, zapisane zamówienie, od dziś, gdy zamówień nie da się już zmienić.
  const giveawayFooter = (date) => (!userId && week && !week.isOpen && date >= today() && data.orders.orders[date]
    ? <GiveawayFooter date={date} />
    : null);
  const orderedDays = data ? data.menu.days.filter(({ date }) => selection[date]?.mainId || selection[date]?.soupId).length : 0;
  const workDays = data ? data.menu.days.filter((d) => !d.holiday).length : 5; // święta się nie liczą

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

          {canEdit && (
            <ToggleButtonGroup
              exclusive
              size="small"
              color="primary"
              value={mode}
              onChange={(e, v) => v && changeMode(v)}
              sx={{ mb: 2 }}
            >
              <ToggleButton value="swipe"><StyleIcon fontSize="small" sx={{ mr: 0.75 }} />Karty</ToggleButton>
              <ToggleButton value="list"><ViewListIcon fontSize="small" sx={{ mr: 0.75 }} />Lista</ToggleButton>
            </ToggleButtonGroup>
          )}

          {canEdit && mode === 'swipe' ? (
            <Box sx={{ maxWidth: 440, mx: 'auto' }}>
              <SwipeOrder
                key={`${weekStart}-${userId ?? 'me'}`}
                days={data.menu.days}
                selection={selection}
                onChange={(date, v) => setSelection((s) => ({ ...s, [date]: v }))}
              />
            </Box>
          ) : mobile ? (
            // Telefon: jeden dzień na raz, zakładki Pn–Pt z ✓ przy zamówionych dniach.
            <>
              <Paper variant="outlined" sx={{ mb: 1.5, position: 'sticky', top: { xs: 56, sm: 64 }, zIndex: 5 }}>
                <Tabs value={dayIndex} onChange={(e, v) => setDayIndex(v)} variant="fullWidth">
                  {data.menu.days.map((d, i) => {
                    const s = selection[d.date];
                    const ordered = !!(s?.mainId || s?.soupId);
                    return (
                      <Tab
                        key={d.date}
                        value={i}
                        sx={{ minWidth: 0, px: 0.5, py: 1, textTransform: 'none' }}
                        label={(
                          <Box sx={{ lineHeight: 1.2 }}>
                            <Box sx={{ fontWeight: 700 }}>{SHORT_DAYS[i]}</Box>
                            <Box sx={{ fontSize: 11, opacity: 0.8 }}>{formatShort(d.date)}</Box>
                            {d.holiday
                              ? <CelebrationIcon sx={{ fontSize: 16, mt: 0.25, color: 'secondary.main' }} />
                              : <CheckCircleIcon sx={{ fontSize: 16, mt: 0.25, color: 'success.main', visibility: ordered ? 'visible' : 'hidden' }} />}
                          </Box>
                        )}
                      />
                    );
                  })}
                </Tabs>
              </Paper>
              {data.menu.days[dayIndex] && (
                <DayCard
                  day={data.menu.days[dayIndex]}
                  disabled={!canEdit}
                  value={selection[data.menu.days[dayIndex].date] ?? {}}
                  onChange={(v) => setSelection({ ...selection, [data.menu.days[dayIndex].date]: v })}
                  footer={giveawayFooter(data.menu.days[dayIndex].date)}
                />
              )}
              <Stack direction="row" sx={{ justifyContent: 'space-between', mt: 1.5 }}>
                <Button startIcon={<ChevronLeftIcon />} disabled={dayIndex === 0} onClick={() => setDayIndex(dayIndex - 1)}>
                  {dayIndex > 0 ? dayName(data.menu.days[dayIndex - 1].date) : 'Poprzedni'}
                </Button>
                <Button endIcon={<ChevronRightIcon />} disabled={dayIndex >= data.menu.days.length - 1} onClick={() => setDayIndex(dayIndex + 1)}>
                  {dayIndex < data.menu.days.length - 1 ? dayName(data.menu.days[dayIndex + 1].date) : 'Następny'}
                </Button>
              </Stack>
            </>
          ) : (
            <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))' }}>
              {data.menu.days.map((day) => (
                <DayCard
                  key={day.date}
                  day={day}
                  disabled={!canEdit}
                  value={selection[day.date] ?? {}}
                  onChange={(v) => setSelection({ ...selection, [day.date]: v })}
                  footer={giveawayFooter(day.date)}
                />
              ))}
            </Box>
          )}

          {canEdit && (
            <Paper
              elevation={6}
              className="no-print"
              sx={{
                position: 'fixed', bottom: 'calc(16px + env(safe-area-inset-bottom, 0px))', left: { xs: 16, md: 276 }, right: 16, px: 2, py: 1.5,
                display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, zIndex: 10,
              }}
            >
              <Stack>
                <Typography variant="body2">
                  {forUser && userId ? `${forUser.firstName} ${forUser.lastName}: ` : ''}
                  <Box component="span" sx={{ whiteSpace: 'nowrap' }}>zamówione dni: <b>{orderedDays}&nbsp;/&nbsp;{workDays}</b></Box>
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
