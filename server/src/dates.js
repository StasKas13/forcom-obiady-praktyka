// Daty trzymamy jako napisy w czasie lokalnym: dzień 'YYYY-MM-DD', termin 'YYYY-MM-DDTHH:MM'.
// Taki format sortuje się poprawnie jako zwykły tekst.

export const pad = (n) => String(n).padStart(2, '0');

export function toISODate(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISODate(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function isISODate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toISODate(parseISODate(s)) === s;
}

export function isLocalDateTime(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(s) && isISODate(s.slice(0, 10))
    && Number(s.slice(11, 13)) < 24 && Number(s.slice(14, 16)) < 60;
}

export function addDays(s, n) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

/** 1 = poniedziałek … 7 = niedziela */
export function weekdayOf(s) {
  return ((parseISODate(s).getDay() + 6) % 7) + 1;
}

export function mondayOf(s) {
  return addDays(s, 1 - weekdayOf(s));
}

/** Dni robocze (pn–pt) tygodnia zaczynającego się w poniedziałek weekStart. */
export function weekDays(weekStart) {
  return [0, 1, 2, 3, 4].map((i) => addDays(weekStart, i));
}

/** Numer tygodnia wg ISO 8601 – potrzebny do stałego menu "parzyste / nieparzyste tygodnie". */
export function isoWeekNumber(s) {
  const d = parseISODate(s);
  d.setDate(d.getDate() + 4 - weekdayOf(s)); // czwartek tego samego tygodnia
  const jan1 = new Date(d.getFullYear(), 0, 1);
  return Math.floor(Math.round((d - jan1) / 86400000) / 7) + 1;
}

export function today() {
  return toISODate(new Date());
}

export function nowLocal() {
  const d = new Date();
  return `${toISODate(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Domyślny termin, gdy admin nie ustawił własnego: czwartek poprzedniego tygodnia, 12:00. */
export function defaultDeadline(weekStart) {
  return `${addDays(weekStart, -4)}T12:00`;
}
