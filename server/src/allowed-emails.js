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

/** Przy starcie serwera: utwórz pusty plik z instrukcją, jeśli go nie ma. */
export function ensureAllowedEmailsFile() {
  const file = allowedEmailsFile();
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, [
    '# Adresy e-mail, które mogą założyć konto w Forcom Obiad (pierwsze logowanie).',
    '# Jeden adres w linii. Linie zaczynające się od # są pomijane.',
    '# Przykład:',
    '# jan.kowalski@forcom.com.pl',
    '',
  ].join('\n'), 'utf8');
  console.log(`Utworzono listę dozwolonych e-maili: ${file}`);
}
