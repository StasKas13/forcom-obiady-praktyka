// Polskie święta państwowe (dni ustawowo wolne od pracy) – w te dni nie da się zamawiać obiadów.
// Liczone automatycznie, bez konfiguracji: stałe daty + święta ruchome zależne od Wielkanocy.
import { addDays, pad } from './dates.js';

const FIXED = {
  '01-01': 'Nowy Rok',
  '01-06': 'Trzech Króli',
  '05-01': 'Święto Pracy',
  '05-03': 'Święto Konstytucji 3 Maja',
  '08-15': 'Wniebowzięcie NMP',
  '11-01': 'Wszystkich Świętych',
  '11-11': 'Narodowe Święto Niepodległości',
  '12-25': 'Boże Narodzenie',
  '12-26': 'Drugi dzień Bożego Narodzenia',
};

/** Data Wielkanocy (niedziela) w kalendarzu gregoriańskim – algorytm Meeusa/Jonesa/Butchera. */
export function easterSunday(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

const cache = new Map();
function holidaysOf(year) {
  if (!cache.has(year)) {
    const map = new Map(Object.entries(FIXED).map(([md, name]) => [`${year}-${md}`, name]));
    if (year >= 2025) map.set(`${year}-12-24`, 'Wigilia Bożego Narodzenia'); // dzień wolny od 2025 r.
    const easter = easterSunday(year);
    map.set(easter, 'Wielkanoc');
    map.set(addDays(easter, 1), 'Poniedziałek Wielkanocny');
    map.set(addDays(easter, 49), 'Zielone Świątki');
    map.set(addDays(easter, 60), 'Boże Ciało');
    cache.set(year, map);
  }
  return cache.get(year);
}

/** Nazwa święta albo null, gdy to zwykły dzień. date: 'RRRR-MM-DD'. */
export function holidayName(date) {
  return holidaysOf(Number(date.slice(0, 4))).get(date) ?? null;
}
