// Ustawia nowe losowe hasło kontu "admin" i wypisuje je: `npm run admin:haslo`.
// Przydatne przed wystawieniem aplikacji do internetu albo gdy hasło zginie.
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { db } from './db.js';

const login = process.argv[2] || 'admin';
const user = db.prepare('SELECT id FROM users WHERE login = ?').get(login);
if (!user) {
  console.error(`Nie ma użytkownika "${login}".`);
  process.exit(1);
}
const password = crypto.randomBytes(9).toString('base64url');
db.prepare(`UPDATE users SET password_hash = ?, role = 'admin', active = 1 WHERE id = ?`)
  .run(bcrypt.hashSync(password, 10), user.id);
db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
console.log(`Nowe hasło dla "${login}": ${password}`);
