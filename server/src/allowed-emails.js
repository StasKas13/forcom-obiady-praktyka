// Lista adresów e-mail, które mogą same założyć konto (pierwsze logowanie).
// Zwykły plik tekstowy: jeden adres w linii, puste linie i linie zaczynające się od # są pomijane.
// Plik jest czytany przy każdym sprawdzeniu, więc dopisanie adresu działa bez restartu serwera.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_FILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'dozwolone-maile.txt');

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function allowedEmailsFile() {
  return process.env.ALLOWED_EMAILS_FILE || DEFAULT_FILE;
}

export function readAllowedEmails() {
  const file = allowedEmailsFile();
  if (!fs.existsSync(file)) return new Set();
  const emails = fs.readFileSync(file, 'utf8')
    .replace(/^﻿/, '') // Notatnik potrafi zapisać plik z BOM
    .split(/\r?\n/)
    .map((line) => line.trim().toLowerCase())
    .filter((line) => line && !line.startsWith('#') && EMAIL_RE.test(line));
  return new Set(emails);
}

export function isEmailAllowed(email) {
  return readAllowedEmails().has(String(email).trim().toLowerCase());
}

const HEADER = [
  '# Adresy e-mail, które mogą założyć konto w Forcom Obiad (pierwsze logowanie).',
  '# Jeden adres w linii. Linie zaczynające się od # są pomijane.',
  '# Przykład:',
  '# jan.kowalski@forcom.com.pl',
];

/** Przy starcie serwera: utwórz pusty plik z instrukcją, jeśli go nie ma. */
export function ensureAllowedEmailsFile() {
  const file = allowedEmailsFile();
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${HEADER.join('\n')}\n`, 'utf8');
  console.log(`Utworzono listę dozwolonych e-maili: ${file}`);
}

/* ───────────── Import listy z pliku (panel admina) ───────────── */

// Adres w dowolnym otoczeniu: „jan@x.pl”, „Jan Kowalski <jan@x.pl>; anna@x.pl”, „jan@x.pl, anna@x.pl”.
const EMAIL_IN_TEXT = /[^\s<>()[\],;:"']+@[^\s<>()[\],;:"']+\.[^\s<>()[\],;:"'.]+/g;

/**
 * Wyciąga adresy z treści pliku. valid – unikalne, małymi literami; invalid – niepuste linie bez adresu
 * (nie licząc komentarzy #), żeby admin wiedział, co zostało pominięte.
 */
export function extractEmails(text) {
  const valid = new Set();
  const invalid = [];
  for (const raw of String(text).replace(/^﻿/, '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const found = (line.match(EMAIL_IN_TEXT) ?? []).map((e) => e.toLowerCase()).filter((e) => EMAIL_RE.test(e));
    if (found.length === 0) invalid.push(line.slice(0, 120));
    for (const e of found) valid.add(e);
  }
  return { valid: [...valid], invalid };
}

/**
 * Zapisuje listę: mode 'merge' dopisuje nowe adresy na końcu pliku (reszta pliku bez zmian),
 * 'replace' zastępuje całą listę. Przed zapisem kopia .bak, zapis atomowy (plik tymczasowy + zamiana).
 */
export function writeAllowedEmails(emails, mode) {
  const file = allowedEmailsFile();
  const current = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').replace(/^﻿/, '') : '';
  let content;
  if (mode === 'replace') {
    content = `${[...HEADER, ...[...new Set(emails)].sort()].join('\n')}\n`;
  } else {
    const existing = readAllowedEmails();
    const toAdd = emails.filter((e) => !existing.has(e));
    const base = current.length && !current.endsWith('\n') ? `${current}\n` : current;
    content = toAdd.length ? `${base || `${HEADER.join('\n')}\n`}${toAdd.join('\n')}\n` : current;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, `${file}.bak`);
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, content, 'utf8');
  fs.renameSync(tmp, file);
}
