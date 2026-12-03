import { useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, Divider, Stack, Typography } from '@mui/material';
import RestaurantIcon from '@mui/icons-material/Restaurant';
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import ReplayIcon from '@mui/icons-material/Replay';
import NoMealsIcon from '@mui/icons-material/NoMeals';
import CelebrationIcon from '@mui/icons-material/Celebration';
import SwipeDeck from './SwipeDeck.jsx';
import { dayName, formatShort } from '../dates.js';

const SHORT_DAYS = ['Pn', 'Wt', 'Śr', 'Cz', 'Pt'];

/**
 * Zamawianie kartami: dzień po dniu najpierw dania główne, potem zupy.
 * W prawo = biorę, w lewo = następne danie. Na końcu podsumowanie tygodnia.
 * selection: { [date]: { mainId, soupId } }, onChange(date, { mainId, soupId }).
 * Zapis zostaje w rodzicu (pasek „Zapisz” na dole strony).
 */
export default function SwipeOrder({ days, selection, onChange }) {
  const [dayIdx, setDayIdx] = useState(0);
  const [phase, setPhase] = useState('main'); // 'main' | 'soup'
  const [cardIdx, setCardIdx] = useState(0);
  const [done, setDone] = useState(false);

  const day = days[dayIdx];
  const sel = selection[day.date] ?? {};
  const list = phase === 'main' ? day.mains : day.soups;
  const item = list[cardIdx];
  const names = (date) => {
    const s = selection[date] ?? {};
    const d = days.find((x) => x.date === date);
    const main = d.mains.find((m) => m.id === s.mainId)?.description;
    const soup = d.soups.find((m) => m.id === s.soupId)?.description;
    return [main, soup && `zupa: ${soup}`].filter(Boolean).join(' + ');
  };

  const jumpTo = (i) => { setDayIdx(i); setPhase('main'); setCardIdx(0); setDone(false); };
  const nextDay = () => (dayIdx < days.length - 1 ? jumpTo(dayIdx + 1) : setDone(true));
  const afterMain = () => {
    if (day.soups.length) { setPhase('soup'); setCardIdx(0); } else nextDay();
  };
  const set = (patch) => onChange(day.date, { ...sel, ...patch });

  const like = () => {
    if (phase === 'main') { set({ mainId: item.id }); afterMain(); } else { set({ soupId: item.id }); nextDay(); }
  };
  const nope = () => setCardIdx(cardIdx + 1);
  const skip = () => {
    if (phase === 'main') { set({ mainId: null }); afterMain(); } else { set({ soupId: null }); nextDay(); }
  };

  const dayChips = (
    <Stack direction="row" spacing={0.75} sx={{ justifyContent: 'center', mb: 2 }}>
      {days.map((d, i) => {
        const s = selection[d.date];
        const ordered = !!(s?.mainId || s?.soupId);
        const current = !done && i === dayIdx;
        return (
          <Chip
            key={d.date}
            onClick={() => jumpTo(i)}
            label={SHORT_DAYS[i]}
            icon={d.holiday ? <CelebrationIcon /> : ordered ? <CheckCircleIcon /> : undefined}
            color={current ? 'primary' : ordered ? 'success' : 'default'}
            variant={current ? 'filled' : 'outlined'}
            sx={{ fontWeight: 600 }}
          />
        );
      })}
    </Stack>
  );

  if (done) {
    return (
      <Box>
        {dayChips}
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>Twój tydzień</Typography>
            <Stack divider={<Divider flexItem />}>
              {days.map((d, i) => (
                <Stack key={d.date} direction="row" spacing={1} sx={{ py: 1, alignItems: 'center' }}>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Typography variant="body2" color="text.secondary">{dayName(d.date)} {formatShort(d.date)}</Typography>
                    <Typography>
                      {d.holiday ? <Box component="span" sx={{ color: 'secondary.main' }}>święto – {d.holiday}</Box>
                        : names(d.date) || <Box component="span" sx={{ color: 'text.disabled' }}>bez obiadu</Box>}
                    </Typography>
                  </Box>
                  <Button size="small" onClick={() => jumpTo(i)}>Zmień</Button>
                </Stack>
              ))}
            </Stack>
            <Alert severity="info" sx={{ mt: 2 }}>Jeśli wszystko się zgadza, kliknij <b>Zapisz</b> na dole ekranu.</Alert>
          </CardContent>
        </Card>
      </Box>
    );
  }

  // Święto państwowe – tego dnia nie zamawiamy, tylko przechodzimy dalej.
  if (day.holiday) {
    return (
      <Box>
        {dayChips}
        <Card sx={{ borderRadius: 4 }}>
          <Box sx={{ bgcolor: 'secondary.main', color: '#fff', px: 2.5, py: 1.5 }}>
            <Typography sx={{ fontWeight: 600 }}>{dayName(day.date)} · {formatShort(day.date)}</Typography>
            <Typography variant="body2" sx={{ opacity: 0.85 }}>Dzień wolny</Typography>
          </Box>
          <Stack sx={{ alignItems: 'center', textAlign: 'center', px: 3, py: 4, gap: 1.5 }}>
            <CelebrationIcon sx={{ fontSize: 48, color: 'secondary.main' }} />
            <Typography variant="h5" sx={{ fontWeight: 600 }}>{day.holiday}</Typography>
            <Typography color="text.secondary">Święto – tego dnia nie zamawiamy obiadów.</Typography>
            <Button variant="contained" onClick={nextDay}>Dalej</Button>
          </Stack>
        </Card>
      </Box>
    );
  }

  const isMain = phase === 'main';
  const chosenId = isMain ? sel.mainId : sel.soupId;
  const header = (
    <Box sx={{ bgcolor: isMain ? 'primary.main' : 'secondary.main', color: '#fff', px: 2.5, py: 1.5 }}>
      <Typography sx={{ fontWeight: 600 }}>{dayName(day.date)} · {formatShort(day.date)}</Typography>
      <Typography variant="body2" sx={{ opacity: 0.85 }}>
        {isMain ? 'Danie główne' : 'Zupa'}{item ? ` · ${cardIdx + 1} z ${list.length}` : ''}
      </Typography>
    </Box>
  );

  return (
    <Box>
      {dayChips}
      {names(day.date) && (
        <Stack sx={{ alignItems: 'center', mb: 1.5 }}>
          <Typography variant="body2" color="text.secondary" align="center">
            Wybrane na ten dzień: <b>{names(day.date)}</b>
          </Typography>
          <Button
            size="small"
            color="error"
            startIcon={<NoMealsIcon />}
            onClick={() => { onChange(day.date, { mainId: null, soupId: null }); nextDay(); }}
          >
            Nie jem tego dnia
          </Button>
        </Stack>
      )}

      {item ? (
        <SwipeDeck
          cardKey={`${day.date}-${phase}-${cardIdx}`}
          onLike={like}
          onNope={nope}
          likeLabel="Biorę"
          nopeLabel="Dalej"
          middle={(
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={skip}
              sx={{ alignSelf: 'flex-start', mt: '12px', borderRadius: 5, textTransform: 'none', color: 'text.secondary', borderColor: 'divider' }}
            >
              {isMain ? 'Bez dania' : 'Bez zupy'}
            </Button>
          )}
        >
          {header}
          <Stack sx={{ alignItems: 'center', textAlign: 'center', px: 3, py: 4, gap: 1.5 }}>
            {isMain ? <RestaurantIcon sx={{ fontSize: 48, color: 'primary.main' }} /> : <SoupKitchenIcon sx={{ fontSize: 48, color: 'secondary.main' }} />}
            <Typography variant="h5" sx={{ fontWeight: 600, lineHeight: 1.3 }}>{item.description}</Typography>
            <Typography color="text.secondary">{item.supplier}</Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              {item.fixed && <Chip label="stałe menu" size="small" variant="outlined" />}
              {chosenId === item.id && <Chip label="Twój obecny wybór" size="small" color="success" />}
            </Stack>
          </Stack>
        </SwipeDeck>
      ) : (
        // Koniec talii (albo brak dań tego dnia)
        <Card sx={{ borderRadius: 4 }}>
          {header}
          <Stack sx={{ alignItems: 'center', textAlign: 'center', px: 3, py: 4, gap: 2 }}>
            <Typography variant="h6">
              {list.length === 0
                ? (isMain ? 'Tego dnia nie ma dań głównych.' : 'Tego dnia nie ma zup.')
                : (isMain ? 'To już wszystkie dania główne.' : 'To już wszystkie zupy.')}
            </Typography>
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: 'wrap', justifyContent: 'center' }}>
              {list.length > 0 && <Button startIcon={<ReplayIcon />} onClick={() => setCardIdx(0)}>Od początku</Button>}
              <Button variant="contained" onClick={skip}>
                {isMain ? (day.soups.length ? 'Bez dania – do zup' : 'Bez dania – dalej') : 'Bez zupy – dalej'}
              </Button>
            </Stack>
          </Stack>
        </Card>
      )}
    </Box>
  );
}
