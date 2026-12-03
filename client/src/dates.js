// Te same konwencje co na serwerze: dzień 'RRRR-MM-DD', termin 'RRRR-MM-DDTHH:MM' (czas lokalny).

const pad = (n) => String(n).padStart(2, '0');

export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function parseISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s, n) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

const weekdayIndex = (s) => (parseISODate(s).getDay() + 6) % 7; // 0 = poniedziałek

export const mondayOf = (s) => addDays(s, -weekdayIndex(s));
export const today = () => toISODate(new Date());
export const currentWeekStart = () => mondayOf(today());
export const nextWeekStart = () => addDays(currentWeekStart(), 7);

export function nowLocal() {
  const d = new Date();
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const DAY_NAMES = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'];
export const dayName = (s) => DAY_NAMES[weekdayIndex(s)];

export function formatDate(s) {
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}

export const formatShort = (s) => `${s.slice(8, 10)}.${s.slice(5, 7)}`;

export function formatDateTime(s) {
  const [date, time] = s.split('T');
  return `${dayName(date).toLowerCase()} ${formatDate(date)}, godz. ${time}`;
}

/** Najbliższy dzień roboczy (dziś, jeśli to pn–pt). */
export function nearestWorkday() {
  let d = today();
  while (weekdayIndex(d) > 4) d = addDays(d, 1);
  return d;
}

export const isWeekend = (s) => weekdayIndex(s) > 4;

/** Przejście o dzień roboczy w przód (dir = 1) albo w tył (dir = -1), z pominięciem weekendu. */
export function shiftWorkday(date, dir) {
  let d = addDays(date, dir);
  while (isWeekend(d)) d = addDays(d, dir);
  return d;
}
