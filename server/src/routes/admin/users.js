import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../../db.js';
import { publicUser } from '../../auth.js';
import { badRequest, HttpError, optStr, reqInt, reqStr, toFlag } from '../../util.js';
import { allowedEmailsFile, readAllowedEmails } from '../../allowed-emails.js';

const router = Router();

function readUser(body, { requirePassword }) {
  const role = body.role === 'admin' ? 'admin' : 'user';
  const password = typeof body.password === 'string' ? body.password : '';
  if (requirePassword && password.length < 6) throw badRequest('Hasło musi mieć co najmniej 6 znaków.');
  if (!requirePassword && password && password.length < 6) throw badRequest('Hasło musi mieć co najmniej 6 znaków.');
  const email = optStr(body.email, 'email', 200);
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw badRequest('Nieprawidłowy adres email.');
  return {
    login: reqStr(body.login, 'login', 50),
    firstName: reqStr(body.firstName, 'imię', 100),
    lastName: reqStr(body.lastName, 'nazwisko', 100),
    email,
    floor: reqInt(body.floor, 'piętro', 0, 99),
    room: optStr(body.room, 'pokój', 20),
    role,
    active: body.active === undefined ? 1 : toFlag(body.active),
    password,
  };
}

function getUser(id) {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) throw new HttpError(404, 'Nie ma takiego użytkownika.');
  return user;
}

/** Podgląd listy dozwolonych e-maili (plik edytuje się poza aplikacją). */
router.get('/allowed-emails', (req, res) => {
  const allowed = [...readAllowedEmails()];
  const taken = new Set(db.prepare(`SELECT lower(email) AS e FROM users WHERE email IS NOT NULL`).all().map((r) => r.e));
  res.json({
    file: allowedEmailsFile(),
    count: allowed.length,
    withoutAccount: allowed.filter((e) => !taken.has(e)).sort(),
  });
});

router.get('/', (req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE').all();
  res.json({ users: rows.map(publicUser) });
});

router.post('/', (req, res) => {
  const u = readUser(req.body ?? {}, { requirePassword: true });
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO users (login, first_name, last_name, email, floor, room, role, active, password_hash)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .run(u.login, u.firstName, u.lastName, u.email, u.floor, u.room, u.role, u.active, bcrypt.hashSync(u.password, 10));
  res.status(201).json({ user: publicUser(getUser(lastInsertRowid)) });
});

router.put('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  getUser(id);
  const u = readUser(req.body ?? {}, { requirePassword: false });
  if (id === req.user.id && (u.role !== 'admin' || !u.active)) {
    throw badRequest('Nie możesz odebrać sobie uprawnień administratora ani dezaktywować własnego konta.');
  }
  db.prepare(`
    UPDATE users SET login = ?, first_name = ?, last_name = ?, email = ?, floor = ?, room = ?, role = ?, active = ?
    WHERE id = ?`)
    .run(u.login, u.firstName, u.lastName, u.email, u.floor, u.room, u.role, u.active, id);
  if (u.password) db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(bcrypt.hashSync(u.password, 10), id);
  if (!u.active) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  res.json({ user: publicUser(getUser(id)) });
});

/** Osoba z historią zamówień jest tylko dezaktywowana, żeby raporty z przeszłości się zgadzały. */
router.delete('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  getUser(id);
  if (id === req.user.id) throw badRequest('Nie możesz usunąć własnego konta.');
  const { n } = db.prepare(`SELECT (SELECT COUNT(*) FROM orders WHERE user_id = ?)
                                 + (SELECT COUNT(*) FROM giveaways WHERE claimed_by = ?)
                                 + (SELECT COUNT(*) FROM surplus_claims WHERE user_id = ?)
                                 + (SELECT COUNT(*) FROM surplus_meals WHERE created_by = ?) AS n`).get(id, id, id, id);
  if (n > 0) {
    db.prepare('UPDATE users SET active = 0 WHERE id = ?').run(id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    return res.json({ deactivated: true });
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ deleted: true });
});

export default router;
