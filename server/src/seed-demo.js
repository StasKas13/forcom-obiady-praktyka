// Dane przykładowe do lokalnego testowania: `npm run seed:demo`.
// Wszystkie osoby i restauracje są fikcyjne. Hasło każdego pracownika demo: test1234.
import bcrypt from 'bcryptjs';
import { db, tx } from './db.js';
import { addDays, mondayOf, today, weekDays } from './dates.js';
import { randomPeople } from './demo-names.js';

const { n } = db.prepare('SELECT COUNT(*) AS n FROM suppliers').get();
if (n > 0) {
  console.log('W bazie są już dostawcy – pomijam dane demo. Usuń server/data/obiady.db, żeby zacząć od zera.');
  process.exit(0);
}

const PEOPLE_COUNT = 20;
const FLOORS = [1, 2, 6, 7, 8, 9, 10];

const WEEKLY = {
  'Bistro Pod Lipą': {
    mains: [
      ['Kotlet schabowy, ziemniaki, kapusta zasmażana', 'Pierogi ruskie z cebulką', 'Penne z kurczakiem i szpinakiem'],
      ['Gulasz wołowy, kasza gryczana, ogórek', 'Naleśniki z twarogiem', 'Filet z dorsza, frytki, surówka'],
      ['Kotlet de volaille, ziemniaki, mizeria', 'Gołąbki w sosie pomidorowym', 'Risotto z grzybami'],
      ['Schab pieczony, kopytka, buraczki', 'Placki ziemniaczane z gulaszem', 'Sałatka z grillowanym kurczakiem'],
      ['Łosoś pieczony, ryż, warzywa', 'Pierogi z mięsem', 'Makaron z tuńczykiem i oliwkami'],
    ],
    soups: ['Ogórkowa', 'Pomidorowa z makaronem', 'Żurek z jajkiem', 'Krem z dyni', 'Barszcz czerwony'],
  },
  'Kuchnia Pani Zosi': {
    mains: [
      ['Pulpety w sosie koperkowym, ziemniaki', 'Leczo z kiełbasą'],
      ['Udko pieczone, ryż, surówka', 'Kopytka z sosem grzybowym'],
      ['Bigos z pieczywem', 'Tortilla z kurczakiem'],
      ['Zrazy wołowe, kasza, buraczki', 'Racuchy z jabłkiem'],
      ['Ryba po grecku, ziemniaki', 'Spaghetti bolognese'],
    ],
    soups: ['Rosół z makaronem', 'Grochówka', 'Kapuśniak', 'Jarzynowa', 'Pieczarkowa'],
  },
};

const FIXED = [
  ['Bistro Pod Lipą', 'Sałatka dnia', 'main'],
  ['Bistro Pod Lipą', 'Grillowana pierś, ryż brązowy, brokuły', 'main'],
  ['Kuchnia Pani Zosi', 'Kotlet mielony, ziemniaki, surówka', 'main'],
];

tx(() => {
  const hash = bcrypt.hashSync('test1234', 10);
  const insUser = db.prepare(`INSERT INTO users (login, first_name, last_name, email, floor, room, password_hash)
                              VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const userIds = [];
  const taken = new Set(db.prepare('SELECT login FROM users').all().map((u) => u.login.toLowerCase()));
  randomPeople(PEOPLE_COUNT, taken).forEach((p, i) => {
    const floor = FLOORS[i % FLOORS.length];
    const { lastInsertRowid } = insUser.run(p.login, p.firstName, p.lastName, `${p.login}@example.com`, floor, `${floor}0${(i % 3) + 1}`, hash);
    userIds.push(lastInsertRowid);
  });

  const insSup = db.prepare('INSERT INTO suppliers (name) VALUES (?)');
  const supIds = {};
  for (const name of Object.keys(WEEKLY)) supIds[name] = insSup.run(name).lastInsertRowid;

  const insItem = db.prepare(`INSERT INTO menu_items (supplier_id, description, category, menu_type, date, position)
                              VALUES (?, ?, ?, 'weekly', ?, ?)`);
  const thisWeek = mondayOf(today());
  for (const weekStart of [thisWeek, addDays(thisWeek, 7)]) {
    weekDays(weekStart).forEach((date, d) => {
      for (const [name, menu] of Object.entries(WEEKLY)) {
        menu.mains[d].forEach((desc, p) => insItem.run(supIds[name], desc, 'main', date, p));
        insItem.run(supIds[name], menu.soups[d], 'soup', date, 0);
      }
    });
  }
  FIXED.forEach(([name, desc, cat], p) => {
    db.prepare(`INSERT INTO menu_items (supplier_id, description, category, menu_type, position)
                VALUES (?, ?, ?, 'fixed', ?)`).run(supIds[name], desc, cat, p);
  });

  // Losowe zamówienia na bieżący tydzień dla ~3/4 osób
  const menuOf = (date, category) => db.prepare(
    `SELECT id FROM menu_items WHERE menu_type = 'weekly' AND date = ? AND category = ?`,
  ).all(date, category).map((r) => r.id);
  const insOrder = db.prepare('INSERT INTO orders (user_id, date, main_item_id, soup_item_id) VALUES (?, ?, ?, ?)');
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  userIds.forEach((uid, i) => {
    if (i % 4 === 3) return;
    for (const date of weekDays(thisWeek)) {
      const roll = Math.random();
      if (roll < 0.15) continue;
      const main = roll < 0.85 ? pick(menuOf(date, 'main')) : null;
      const soup = roll > 0.5 ? pick(menuOf(date, 'soup')) : null;
      if (main || soup) insOrder.run(uid, date, main, soup);
    }
  });
});

const sample = db.prepare(`SELECT login FROM users WHERE role = 'user' ORDER BY id LIMIT 3`).all().map((u) => u.login);
console.log(`Dodano dane demo: ${PEOPLE_COUNT} pracowników (hasło: test1234), 2 dostawców, menu na ten i przyszły tydzień.`);
console.log(`Przykładowe loginy: ${sample.join(', ')}`);
