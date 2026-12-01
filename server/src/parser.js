// Rozpoznaje menu tygodniowe z treści maila wklejonej przez admina.
// Szuka nagłówków dni (nazwa dnia albo data), linie pod nagłówkiem traktuje jako dania.
// Wynik zawsze trafia do siatki w panelu admina do ręcznej poprawki – parser nie musi być idealny.

import { parseISODate, weekDays } from './dates.js';

const DAY_PATTERNS = [
  /^poniedzia[lł]ek/,
  /^wtorek/,
  /^[sś]roda/,
  /^czwartek/,
  /^pi[aą]tek/,
];

const SOUP_PATTERN = new RegExp(
  '^(zupa|zupka|krem\\b|krem z|rosó?ł|roso[lł]|barszcz|[zż]urek|ch[lł]odnik|flaki|flaczki|krupnik|'
  + 'kapu[sś]niak|grochówka|grochowka|zalewajka|'
  + '(pomidorowa|og[oó]rkowa|jarzynowa|pieczarkowa|grzybowa|kalafiorowa|broku[lł]owa|fasolowa|'
  + 'gulaszowa|soczewicowa|ziemniaczana|szczawiowa|koperkowa|cebulowa|dyniowa|porowa|selerowa|'
  + 'marchewkowa|kminkowa|czosnkowa|kartoflanka|minestrone|tajska|ramen)\\b)',
  'i',
);

const IGNORED_LINE = /^(menu|jad[lł]ospis|smacznego|zapraszamy|pozdrawiam|pozdrowienia|dzie[nń] dobry|witam|ceny?\b|tydzie[nń]|od\s+\d|w\s+dniach|zam[oó]wienia\s+(do|przyjmujemy)|tel\.?|telefon|www\.|http)/i;

const DATE_RE = /(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?/;

// "Codziennie dostępne: sałatka grecka, wrap" – to nie jest menu konkretnego dnia, tylko kandydat do stałego menu.
const DAILY_LINE = /^(codziennie|dost[eę]pne codziennie|codziennie dost[eę]pne|w sta[lł]ej ofercie|sta[lł]e menu)\b[^:]*:?\s*/i;

function cleanLine(raw) {
  return raw
    .replace(/\t/g, ' ')
    .replace(/^[\s\-–—•*·▪►>|]+/, '')
    .replace(/^\d{1,2}[.)]\s+/, '')
    .replace(/\s*[-–—:]?\s*\d+(?:[.,]\d{1,2})?\s*(?:zł|zl|pln)\.?\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const shortDate = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

/** Usuwa daty i interpunkcję z brzegów: "(08.12.2026)" → "", ": Pierogi, surówka" → "Pierogi, surówka". */
function stripDates(text) {
  return text
    .replace(new RegExp(DATE_RE.source, 'g'), ' ')
    .replace(/^[\s,:;.\-–—()[\]]+|[\s,:;.\-–—()[\]]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Zwraca { dayIndex, rest } jeśli linia jest nagłówkiem dnia, w przeciwnym razie null. */
function matchDayHeader(line, days) {
  const lower = line.toLowerCase();
  for (let i = 0; i < DAY_PATTERNS.length; i++) {
    const m = lower.match(DAY_PATTERNS[i]);
    if (m) {
      // "Poniedziałek 07.12: Pierogi ruskie" – po nagłówku może od razu stać pierwsze danie.
      return { dayIndex: i, rest: stripDates(line.slice(m[0].length)) };
    }
  }
  // Nagłówek w postaci samej daty, np. "07.12.2026" albo "07.12 –".
  const dm = line.match(DATE_RE);
  if (dm && dm.index === 0) {
    const rest = stripDates(line);
    const idx = days.findIndex((iso) => {
      const d = parseISODate(iso);
      return Number(dm[1]) === d.getDate() && Number(dm[2]) === d.getMonth() + 1;
    });
    if (idx >= 0) return { dayIndex: idx, rest };
  }
  return null;
}

export function isSoup(text) {
  return SOUP_PATTERN.test(text.trim());
}

/** Usuwa etykietę typu "Zupa:" / "Zupa dnia –", zostawiając samą nazwę zupy. */
function stripSoupLabel(text) {
  const s = text.replace(/^zupa(\s+dnia)?\s*[:\-–—]\s*/i, '').trim();
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
}

/**
 * @param {string} text treść maila
 * @param {string} weekStart poniedziałek tygodnia, którego dotyczy menu (RRRR-MM-DD)
 * @returns {{ days: {date: string, mains: string[], soups: string[]}[], warnings: string[] }}
 */
export function parseMenuText(text, weekStart) {
  const dates = weekDays(weekStart);
  const days = dates.map((date) => ({ date, mains: [], soups: [] }));
  const warnings = [];
  let current = -1;
  let skippedBeforeHeader = 0;
  let headersFound = 0;

  const dailyItems = [];

  const addOne = (line) => {
    if (line.length < 3 || /^[-–—.]+$/.test(line) || IGNORED_LINE.test(line)) return;
    if (current < 0) {
      skippedBeforeHeader++;
      return;
    }
    if (isSoup(line)) {
      const soup = stripSoupLabel(line);
      if (soup.length >= 3) days[current].soups.push(soup);
    } else {
      days[current].mains.push(line);
    }
  };

  const addDish = (raw) => {
    const line = cleanLine(raw);
    const daily = line.match(DAILY_LINE);
    if (daily) {
      const rest = line.slice(daily[0].length).trim();
      if (rest) dailyItems.push(rest.replace(/[.;]+$/, ''));
      return;
    }
    // Kilka dań w jednej linii: "Kotlet, frytki / Gołąbki" albo "Naleśniki; Pulpety; żurek".
    // Ukośnik dzieli tylko otoczony spacjami, żeby nie rozbić np. "ryż/ziemniaki".
    const parts = line.split(/\s+\/\s+|\s*;\s*/).map(cleanLine).filter(Boolean);
    parts.forEach(addOne);
  };

  for (const rawLine of String(text || '').split(/\r?\n/)) {
    const line = cleanLine(rawLine);
    if (!line) continue;
    const header = matchDayHeader(line, dates);
    if (header) {
      current = header.dayIndex;
      headersFound++;
      if (header.rest.length >= 3) addDish(header.rest);
      continue;
    }
    addDish(rawLine);
  }

  if (dailyItems.length > 0) {
    warnings.push(`Pozycje dostępne codziennie (${dailyItems.join('; ')}) nie zostały przypisane do dni – dodaj je w „Stałym menu”.`);
  }
  if (headersFound === 0) {
    warnings.push('Nie znaleziono nagłówków dni (np. „Poniedziałek” albo „07.12”). Uzupełnij siatkę ręcznie.');
  }
  if (skippedBeforeHeader > 0 && headersFound > 0) {
    warnings.push(`Pominięto ${skippedBeforeHeader} lin. przed pierwszym nagłówkiem dnia.`);
  }
  days.forEach((d) => {
    if (headersFound > 0 && d.mains.length === 0 && d.soups.length === 0) {
      warnings.push(`Brak dań na dzień ${shortDate(d.date)}.`);
    }
    if (d.soups.length > 1) {
      warnings.push(`${shortDate(d.date)}: rozpoznano ${d.soups.length} zupy – sprawdź, czy to na pewno zupy.`);
    }
  });

  return { days, warnings };
}
