import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../db.js';
import {
  assertLoginAllowed, clearLoginFailures, createSession, publicUser, recordLoginFailure, requireAuth, SESSION_COOKIE,
} from '../auth.js';
import { badRequest, HttpError } from '../util.js';

const router = Router();

router.post('/login', (req, res) => {
  const login = typeof req.body?.login === 'string' ? req.body.login.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const limitKeys = [`ip:${req.ip}`, `login:${login.toLowerCase()}`];
  assertLoginAllowed(limitKeys);
  const user = db.prepare('SELECT * FROM users WHERE login = ? AND active = 1').get(login);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    recordLoginFailure(limitKeys);
    throw new HttpError(401, 'Nieprawidłowy login lub hasło.');
  }
  clearLoginFailures(limitKeys[1]);
  createSession(req, res, user.id);
  res.json({ user: publicUser(user) });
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
