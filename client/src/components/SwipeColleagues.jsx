import { useState } from 'react';
import { Avatar, Box, Button, Card, Chip, Stack, Typography } from '@mui/material';
import ReplayIcon from '@mui/icons-material/Replay';
import SwipeDeck from './SwipeDeck.jsx';
import { api } from '../api.js';
import { useNotify } from '../notify.jsx';
import { dayName, formatShort, mondayOf } from '../dates.js';

const describe = (p) => [p.main, p.soup && `zupa: ${p.soup}`].filter(Boolean).join(' + ');

/**
 * Przeglądanie zamówień kolegów z piętra kartami.
 * W prawo = „Też to biorę” (od razu zamawia to samo na ten dzień), w lewo = następna osoba.
 */
export default function SwipeColleagues({ date, people, meId, onOrdered }) {
  const notify = useNotify();
  const [idx, setIdx] = useState(0);
  const others = people.filter((p) => p.userId !== meId);
  const mine = people.find((p) => p.userId === meId);
  const person = others[idx];

  const copy = async () => {
    const p = person;
    setIdx((i) => i + 1);
    try {
      await api('/orders', {
        method: 'PUT',
        body: { weekStart: mondayOf(date), days: { [date]: { mainId: p.mainId ?? null, soupId: p.soupId ?? null } } },
      });
      notify(`Zamówione na ${dayName(date).toLowerCase()}: ${describe(p)}`);
      onOrdered();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const myLine = (
    <Typography variant="body2" color="text.secondary" align="center" sx={{ mb: 1.5 }}>
      {mine ? <>Twoje zamówienie na ten dzień: <b>{describe(mine)}</b></> : 'Nie masz jeszcze zamówienia na ten dzień.'}
    </Typography>
  );

  if (others.length === 0) {
    return <Typography color="text.secondary" align="center" sx={{ py: 4 }}>Nikt inny z Twojego piętra nie zamówił jeszcze obiadu na ten dzień.</Typography>;
  }

  if (!person) {
    return (
      <Box>
        {myLine}
        <Card sx={{ borderRadius: 4, p: 4, textAlign: 'center' }}>
          <Typography variant="h6" sx={{ mb: 2 }}>To wszyscy z Twojego piętra na {dayName(date).toLowerCase()}.</Typography>
          <Button startIcon={<ReplayIcon />} onClick={() => setIdx(0)}>Od początku</Button>
        </Card>
      </Box>
    );
  }

  const initials = `${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`.toUpperCase();
  return (
    <Box>
      {myLine}
      <SwipeDeck cardKey={`${date}-${person.userId}`} onLike={copy} onNope={() => setIdx(idx + 1)} likeLabel="Też to biorę" nopeLabel="Dalej">
        <Box sx={{ bgcolor: 'primary.main', color: '#fff', px: 2.5, py: 1.5 }}>
          <Typography sx={{ fontWeight: 600 }}>{dayName(date)} · {formatShort(date)}</Typography>
          <Typography variant="body2" sx={{ opacity: 0.85 }}>{idx + 1} z {others.length}</Typography>
        </Box>
        <Stack sx={{ alignItems: 'center', textAlign: 'center', px: 3, py: 4, gap: 1.5 }}>
          <Avatar sx={{ width: 64, height: 64, bgcolor: 'secondary.main', fontSize: 26 }}>{initials}</Avatar>
          <Typography variant="h6">{person.firstName} {person.lastName}</Typography>
          <Typography variant="body2" color="text.secondary">zamawia:</Typography>
          {person.main && (
            <Box>
              <Typography variant="h5" sx={{ fontWeight: 600, lineHeight: 1.3 }}>{person.main}</Typography>
              <Typography variant="body2" color="text.secondary">{person.mainSupplier}</Typography>
            </Box>
          )}
          {person.soup && (
            <Chip label={`zupa: ${person.soup}`} variant="outlined" sx={{ maxWidth: '100%', height: 'auto', '& .MuiChip-label': { whiteSpace: 'normal', py: 0.5 } }} />
          )}
          {mine && mine.mainId === person.mainId && mine.soupId === person.soupId && (
            <Chip label="Masz to samo" size="small" color="success" />
          )}
        </Stack>
      </SwipeDeck>
    </Box>
  );
}
