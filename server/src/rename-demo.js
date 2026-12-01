// Losuje nowe imiona i nazwiska (oraz loginy i e-maile) wszystkim zwykłym użytkownikom: `npm run demo:losuj`.
// Konta adminów, piętra, pokoje, hasła i zamówienia zostają bez zmian. Tylko do danych demo!
import { db, tx } from './db.js';
import { randomPeople } from './demo-names.js';

const users = db.prepare(`SELECT id FROM users WHERE role = 'user' ORDER BY id`).all();
const adminLogins = new Set(db.prepare(`SELECT login FROM users WHERE role = 'admin'`).all().map((u) => u.login.toLowerCase()));
const people = randomPeople(users.length, adminLogins);

tx(() => {
  // Najpierw tymczasowe loginy, żeby nowe nie zderzyły się ze starymi (login jest unikalny).
  for (const u of users) db.prepare('UPDATE users SET login = ? WHERE id = ?').run(`__tmp_${u.id}`, u.id);
  users.forEach((u, i) => {
    const p = people[i];
    db.prepare('UPDATE users SET login = ?, first_name = ?, last_name = ?, email = ? WHERE id = ?')
      .run(p.login, p.firstName, p.lastName, `${p.login}@example.com`, u.id);
  });
});

console.log(`Przelosowano ${users.length} osób. Przykładowe loginy: ${people.slice(0, 3).map((p) => p.login).join(', ')}`);
