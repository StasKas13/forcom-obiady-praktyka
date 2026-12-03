import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import {
  assertLoginAllowed, clearLoginFailures, createSession, publicUser, recordLoginFailure, requireAuth, SESSION_COOKIE,
} from '../auth.js';
import { badRequest, HttpError, optStr, reqInt, reqStr } from '../util.js';
import { EMAIL_RE, isEmailAllowed } from '../allowed-emails.js';

const router = Router();

/** Konto (także nieaktywne) przypisane do adresu e-mail albo loginu. */
const findAccount = (loginOrEmail) => db.prepare(
  'SELECT * FROM users WHERE login = ? OR email = ? COLLATE NOCASE',
).get(loginOrEmail, loginOrEmail);

/** Logowanie e-mailem firmowym albo loginem (np. konto „admin” bez e-maila). */
router.post('/login', (req, res) => {
  const login = typeof req.body?.login === 'string' ? req.body.login.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const limitKeys = [`ip:${req.ip}`, `login:${login.toLowerCase()}`];
  assertLoginAllowed(limitKeys);
  const account = login ? findAccount(login) : null;
  if (!account && EMAIL_RE.test(login) && isEmailAllowed(login)) {
    // Adres jest na liście, ale konta jeszcze nie ma – frontend pokaże formularz zakładania hasła.
    // Liczone do limitu prób, żeby nie dało się masowo sprawdzać, które adresy są na liście.
    recordLoginFailure(limitKeys);
    throw new HttpError(401, 'To Twoje pierwsze logowanie – ustaw hasło, żeby założyć konto.', 'FIRST_LOGIN');
  }
  if (!account && EMAIL_RE.test(login)) {
    // Bez tego komunikatu osoba spoza listy widziała „złe hasło” i nie wiedziała, że trzeba poprosić o dopisanie.
    recordLoginFailure(limitKeys);
    throw new HttpError(401, 'Nie ma konta dla tego adresu, a adresu nie ma na liście uprawnionych. Poproś administratora o dopisanie.');
  }
  if (!account || !account.active || !bcrypt.compareSync(password, account.password_hash)) {
    recordLoginFailure(limitKeys);
    throw new HttpError(401, 'Nieprawidłowy e-mail/login lub hasło.');
  }
  clearLoginFailures(limitKeys[1]);
  createSession(req, res, account.id);
  res.json({ user: publicUser(account) });
});

/**
 * Pierwsze logowanie: osoba z adresem z listy dozwolonych zakłada konto i ustawia hasło.
 * Nowe konto ma zawsze typ „zwykły” (user).
 */
router.post('/register', (req, res) => {
  const limitKeys = [`ip:${req.ip}`];
  assertLoginAllowed(limitKeys);
  const body = req.body ?? {};
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  if (!EMAIL_RE.test(email)) throw badRequest('Podaj poprawny adres e-mail.');
  if (!isEmailAllowed(email)) {
    recordLoginFailure(limitKeys);
    throw new HttpError(403, 'Tego adresu nie ma na liście uprawnionych. Poproś administratora o dopisanie.');
  }
  if (findAccount(email)) {
    recordLoginFailure(limitKeys);
    throw new HttpError(409, 'Konto dla tego adresu już istnieje – zaloguj się hasłem.');
  }
  const firstName = reqStr(body.firstName, 'imię', 100);
  const lastName = reqStr(body.lastName, 'nazwisko', 100);
  const floor = reqInt(body.floor, 'piętro', 0, 99);
  const room = optStr(body.room, 'pokój', 20);
  if (typeof body.password !== 'string' || body.password.length < 6) {
    throw badRequest('Hasło musi mieć co najmniej 6 znaków.');
  }

  const { lastInsertRowid } = db.prepare(`
    INSERT INTO users (login, first_name, last_name, email, floor, room, role, password_hash)
    VALUES (?, ?, ?, ?, ?, ?, 'user', ?)`)
    .run(email, firstName, lastName, email, floor, room, bcrypt.hashSync(body.password, 10));
  createSession(req, res, lastInsertRowid);
  res.status(201).json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(lastInsertRowid)) });
});

router.post('/logout', (req, res) => {
  if (req.sessionToken) db.prepare('DELETE FROM sessions WHERE token = ?').run(req.sessionToken);
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ ok: true });
});

router.get('/me', (req, res) => {
  res.json({ user: req.user ?? null });
});

router.post('/password', requireAuth, (req, res) => {
  const { oldPassword, newPassword } = req.body ?? {};
  if (typeof newPassword !== 'string' || newPassword.length < 6) {
    throw badRequest('Nowe hasło musi mieć co najmniej 6 znaków.');
  }
  const user = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user.id);
  if (typeof oldPassword !== 'string' || !bcrypt.compareSync(oldPassword, user.password_hash)) {
    throw badRequest('Obecne hasło jest nieprawidłowe.');
  }
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(newPassword, 10), req.user.id);
  // Wyloguj pozostałe urządzenia, bieżąca sesja zostaje.
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?').run(req.user.id, req.sessionToken);
  res.json({ ok: true });
});

export default router;
