// Obiady do wzięcia: oddane przez innych („Nie zjem – oddaję”) i z górki (dodane przez admina).
// Wspólny stan dla całej aplikacji + krótki pasek pod nagłówkiem i wyskakujące powiadomienia o nowościach.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Alert, Button, Stack } from '@mui/material';
import { api } from './api.js';
import { useNotify } from './notify.jsx';
import { dayName, formatShort, today } from './dates.js';

const POLL_MS = 30000; // co 30 s sprawdzamy, czy ktoś coś oddał, zaklepał albo admin dodał górkę
export const TAKEAWAY_PATH = '/do-wziecia';

const GiveawayContext = createContext({ data: null, refresh: () => {}, count: 0 });
export const useGiveaways = () => useContext(GiveawayContext);

export const dishText = (g) => [g.main, g.soup && `zupa: ${g.soup}`].filter(Boolean).join(' + ');
export const whenText = (date) => (date === today() ? 'dziś' : `${dayName(date).toLowerCase()} ${formatShort(date)}`);
export const personText = (p) => `${p.firstName} ${p.lastName}`;
export const pickupText = (g) => `piętro ${g.giver.floor}${g.giver.room ? `, pok. ${g.giver.room}` : ''}`;

/** Ile obiadów mogę teraz wziąć (oddane przez innych + górka z wolnymi porcjami, której jeszcze nie mam). */
const countAvailable = (d) => (d ? d.available.length + d.surplus.filter((s) => s.remaining > 0 && !s.claimedByMe).length : 0);

export function GiveawayProvider({ children }) {
  const notify = useNotify();
  const [data, setData] = useState(null);
  const seen = useRef(null); // co już widzieliśmy – wyskakujemy tylko z nowościami

  const refresh = useCallback(async () => {
    try {
      const d = await api('/giveaways');
      const prev = seen.current;
      if (prev) {
        const fresh = d.available.filter((g) => !prev.available.has(g.id));
        const freshSurplus = d.surplus.filter((s) => s.remaining > 0 && !prev.surplus.has(s.id));
        const claimedNow = d.mine.filter((g) => g.status === 'claimed' && !prev.claimedMine.has(g.id));
        if (fresh.length) notify(`Jest do wzięcia obiad na ${whenText(fresh[0].date)}: ${dishText(fresh[0])}`, 'info');
        else if (freshSurplus.length) notify(`Obiady z górki na ${whenText(freshSurplus[0].date)}: ${freshSurplus[0].description}`, 'info');
        if (claimedNow.length) notify(`Twój obiad na ${whenText(claimedNow[0].date)} zaklepał(a) ${personText(claimedNow[0].claimer)}`, 'success');
      }
      seen.current = {
        available: new Set(d.available.map((g) => g.id)),
        surplus: new Set(d.surplus.map((s) => s.id)),
        claimedMine: new Set(d.mine.filter((g) => g.status === 'claimed').map((g) => g.id)),
      };
      setData(d);
    } catch {
      /* np. chwilowy brak sieci – spróbujemy przy następnym odświeżeniu */
    }
  }, [notify]);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, POLL_MS);
    const onFocus = () => document.visibilityState === 'visible' && refresh();
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onFocus);
      window.removeEventListener('focus', onFocus);
    };
  }, [refresh]);

  const value = useMemo(() => ({ data, refresh, count: countAvailable(data) }), [data, refresh]);
  return <GiveawayContext.Provider value={value}>{children}</GiveawayContext.Provider>;
}

/**
 * Krótki pasek pod nagłówkiem (poza zakładką „Obiady do wzięcia”, gdzie jest wszystko w szczegółach):
 * „Są obiady do wzięcia (N) → Zobacz” oraz najważniejsze statusy moich oddanych / zaklepanych obiadów.
 */
export function GiveawayBanner() {
  const { data, count } = useGiveaways();
  const { pathname } = useLocation();
  if (!data || pathname === TAKEAWAY_PATH) return null;

  const items = [];
  if (count > 0) {
    items.push(
      <Alert
        key="count"
        severity="success"
        icon={<span style={{ fontSize: 20 }}>🍽️</span>}
        action={<Button component={Link} to={TAKEAWAY_PATH} color="success" variant="contained" size="small">Zobacz</Button>}
      >
        <b>Są obiady do wzięcia ({count})</b> – kto pierwszy, ten lepszy.
      </Alert>,
    );
  }
  for (const g of data.claimedByMe) {
    items.push(
      <Alert key={`c${g.id}`} severity="info">
        <b>Zaklepany!</b> Obiad na {whenText(g.date)} od {personText(g.giver)}. Odbiór: {pickupText(g)}.
      </Alert>,
    );
  }
  for (const s of data.surplus.filter((x) => x.claimedByMe)) {
    items.push(
      <Alert key={`s${s.id}`} severity="info">
        <b>Zaklepany z górki:</b> {s.description} na {whenText(s.date)}. Odbiór: {s.pickup}.
      </Alert>,
    );
  }
  for (const g of data.mine) {
    items.push(g.status === 'claimed' ? (
      <Alert key={`m${g.id}`} severity="success">
        Twój obiad na {whenText(g.date)} zaklepał(a) <b>{personText(g.claimer)}</b> (piętro {g.claimer.floor}) – odbierze go od Ciebie.
      </Alert>
    ) : (
      <Alert key={`m${g.id}`} severity="warning" action={<Button component={Link} to={TAKEAWAY_PATH} color="inherit" size="small">Szczegóły</Button>}>
        Twój obiad na {whenText(g.date)} czeka, aż ktoś go zaklepie.
      </Alert>
    ));
  }
  if (items.length === 0) return null;
  return <Stack spacing={1} sx={{ mb: 2 }} className="no-print">{items}</Stack>;
}
