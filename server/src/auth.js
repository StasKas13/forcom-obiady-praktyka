import crypto from 'node:crypto';
import { db } from './db.js';
import { HttpError } from './util.js';

export const SESSION_COOKIE = 'obiady_sid';
const SESSION_DAYS = 30;

export function publicUser(u) {
  return {
    id: u.id,
    login: u.login,
    firstName: u.first_name,
    lastName: u.last_name,
    email: u.email,
    floor: u.floor,
    room: u.room,
    role: u.role,
    active: !!u.active,
  };
}

export function createSession(req, res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const maxAge = SESSION_DAYS * 24 * 60 * 60 * 1000;
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
    .run(token, userId, new Date(Date.now() + maxAge).toISOString());
  // Przez HTTPS (np. tunel) ciasteczko idzie tylko szyfrowanym połączeniem; lokalnie po http też działa.
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', secure: req.secure, maxAge, path: '/' });
}

/* Ochrona przed zgadywaniem haseł: limit nieudanych logowań na adres IP i na login. */
const FAIL_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILS = 10;
const failedLogins = new Map();

export function assertLoginAllowed(keys) {
  const now = Date.now();
  for (const key of keys) {
    const entry = failedLogins.get(key);
    if (entry && now - entry.first < FAIL_WINDOW_MS && entry.count >= MAX_FAILS) {
      throw new HttpError(429, 'Za dużo nieudanych prób logowania. Spróbuj ponownie za kilkanaście minut.');
    }
  }
}

export function recordLoginFailure(keys) {
  const now = Date.now();
  if (failedLogins.size > 10000) {
    for (const [k, v] of failedLogins) if (now - v.first >= FAIL_WINDOW_MS) failedLogins.delete(k);
  }
  for (const key of keys) {
    const entry = failedLogins.get(key);
    if (!entry || now - entry.first >= FAIL_WINDOW_MS) failedLogins.set(key, { count: 1, first: now });
    else entry.count++;
  }
}

export function clearLoginFailures(key) {
  failedLogins.delete(key);
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

/** Ustawia req.user, jeśli przeglądarka przysłała ważną sesję aktywnego użytkownika. */
export function loadUser(req, res, next) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) {
    const row = db.prepare(`
      SELECT u.*, s.expires_at
      FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND u.active = 1`).get(token);
    if (row && row.expires_at > new Date().toISOString()) {
      req.user = publicUser(row);
      req.sessionToken = token;
    }
  }
  next();
}

export function requireAuth(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Zaloguj się.');
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) throw new HttpError(401, 'Zaloguj się.');
  if (req.user.role !== 'admin') throw new HttpError(403, 'Brak uprawnień administratora.');
  next();
}
