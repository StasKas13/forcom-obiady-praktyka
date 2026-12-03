import { isISODate, mondayOf } from './dates.js';

export class HttpError extends Error {
  /** code – opcjonalny kod dla frontendu, np. 'FIRST_LOGIN' */
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const badRequest = (message) => new HttpError(400, message);

export function reqStr(value, label, max = 200) {
  if (typeof value !== 'string' || !value.trim()) throw badRequest(`Pole „${label}” jest wymagane.`);
  const s = value.trim();
  if (s.length > max) throw badRequest(`Pole „${label}” jest za długie (maks. ${max} znaków).`);
  return s;
}

export function optStr(value, label, max = 200) {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string') throw badRequest(`Nieprawidłowa wartość pola „${label}”.`);
  const s = value.trim();
  if (s.length > max) throw badRequest(`Pole „${label}” jest za długie (maks. ${max} znaków).`);
  return s || null;
}

export function reqInt(value, label, min, max) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  if (!Number.isInteger(n) || n < min || n > max) {
    throw badRequest(`Pole „${label}” musi być liczbą całkowitą z zakresu ${min}–${max}.`);
  }
  return n;
}

export function optId(value, label) {
  if (value === undefined || value === null || value === '') return null;
  return reqInt(value, label, 1, Number.MAX_SAFE_INTEGER);
}

export function reqDate(value, label = 'data') {
  if (!isISODate(value)) throw badRequest(`Nieprawidłowa ${label} (oczekiwano RRRR-MM-DD).`);
  return value;
}

/** Przyjmuje dowolny dzień tygodnia i zwraca jego poniedziałek. */
export function reqWeek(value) {
  return mondayOf(reqDate(value, 'data tygodnia'));
}

export const toFlag = (v) => (v === true || v === 1 || v === '1' || v === 'true' ? 1 : 0);
