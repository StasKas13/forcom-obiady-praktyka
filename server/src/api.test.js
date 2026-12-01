import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, mondayOf, nowLocal, today } from './dates.js';

process.env.DB_FILE = ':memory:';
const { createApp } = await import('./app.js');

let server;
let base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => server.close());

/** Minimalny klient trzymający ciasteczko sesji. */
function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: res.status, body: await res.json() };
  };
}

const nextWeek = addDays(mondayOf(today()), 7);
const lastWeek = addDays(mondayOf(today()), -7);

test('pełny scenariusz: menu → zamówienia → raporty', async () => {
  const admin = client();
  assert.equal((await admin('POST', '/auth/login', { login: 'admin', password: 'zle' })).status, 401);
  assert.equal((await admin('POST', '/auth/login', { login: 'admin', password: 'admin' })).status, 200);
  // Termin domyślny (czwartek) mógł już minąć, zależnie od dnia uruchomienia testu.
  await admin('PUT', `/admin/weeks/${nextWeek}`, { deadline: `${addDays(nextWeek, 7)}T12:00` });

  // Użytkownicy na różnych piętrach
  const mk = (login, floor) => admin('POST', '/admin/users', {
    login, firstName: login, lastName: 'Test', floor, room: `${floor}01`, password: 'haslo123',
  });
  const u10 = (await mk('jan', 10)).body.user;
  await mk('ola', 10);
  await mk('ewa', 8);
  assert.equal((await mk('jan', 3)).status, 409, 'zajęty login');

  // Dostawca i menu tygodniowe
  const sup = (await admin('POST', '/admin/suppliers', { name: 'Bistro' })).body.supplier;
  const [mon, tue] = [nextWeek, addDays(nextWeek, 1)];
  let r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: nextWeek, supplierId: sup.id,
    days: [{ date: mon, mains: ['Pierogi', 'Kotlet'], soups: ['Żurek'] }, { date: tue, mains: ['Gulasz'], soups: [] }],
  });
  assert.equal(r.status, 200);
  await admin('POST', '/admin/menu/fixed', { supplierId: sup.id, description: 'Sałatka', category: 'main' });

  const menu = (await admin('GET', `/menu?week=${nextWeek}`)).body.days;
  assert.deepEqual(menu[0].mains.map((m) => m.description), ['Pierogi', 'Kotlet', 'Sałatka']);
  assert.deepEqual(menu[0].soups.map((m) => m.description), ['Żurek']);
  const [pierogi, kotlet] = menu[0].mains;
  const zurek = menu[0].soups[0];

  // Pracownik zamawia: danie + zupa w pn, sama zupa nie jest możliwa we wtorek (brak zupy)
  const jan = client();
  await jan('POST', '/auth/login', { login: 'jan', password: 'haslo123' });
  r = await jan('PUT', '/orders', { weekStart: nextWeek, days: { [mon]: { mainId: pierogi.id, soupId: zurek.id } } });
  assert.equal(r.status, 200);
  // zupa w miejscu dania głównego → odrzucone (nie da się zamówić dwóch dań głównych ani pomylić kategorii)
  r = await jan('PUT', '/orders', { weekStart: nextWeek, days: { [mon]: { mainId: zurek.id } } });
  assert.equal(r.status, 400);
  // danie z innego dnia → odrzucone
  r = await jan('PUT', '/orders', { weekStart: nextWeek, days: { [tue]: { mainId: kotlet.id } } });
  assert.equal(r.status, 400);
  // pracownik nie widzi panelu admina
  assert.equal((await jan('GET', '/admin/users')).status, 403);

  const ola = client();
  await ola('POST', '/auth/login', { login: 'ola', password: 'haslo123' });
  await ola('PUT', '/orders', { weekStart: nextWeek, days: { [mon]: { soupId: zurek.id } } });

  // Na piętro
  const floors = (await admin('GET', `/admin/floors?date=${mon}`)).body;
  assert.equal(floors.floors.length, 1);
  assert.equal(floors.floors[0].floor, 10);
  assert.equal(floors.floors[0].people.length, 2);
  assert.deepEqual(floors.totals, { people: 2, mains: 1, soups: 2 });

  // Stan zamówień: ewa i admin nie zamówili
  const status = (await admin('GET', `/admin/status?week=${nextWeek}`)).body;
  assert.equal(status.orderedCount, 2);
  assert.deepEqual(status.notOrdered.map((u) => u.firstName).sort(), ['Administrator', 'ewa']);

  // Danie domyślne + podsumowanie
  await admin('PUT', '/admin/default-portions', { date: mon, menuItemId: kotlet.id, quantity: 3 });
  const summary = (await admin('GET', `/admin/summary?week=${nextWeek}`)).body;
  const monRows = summary.suppliers[0].days[0].items;
  assert.equal(monRows.find((x) => x.description === 'Kotlet').total, 3);
  assert.equal(monRows.find((x) => x.description === 'Żurek').ordered, 2);

  // Dania z zamówieniami nie da się skasować przy ponownym zapisie menu, ale da się poprawić opis
  r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: nextWeek, supplierId: sup.id, days: [{ date: mon, mains: ['Kotlet'], soups: ['Żurek'] }],
  });
  assert.equal(r.status, 409);
  r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: nextWeek, supplierId: sup.id, days: [{ date: mon, mains: ['Pierogi ruskie', 'Kotlet'], soups: ['Żurek'] }],
  });
  assert.equal(r.status, 200);
  const order = (await jan('GET', `/orders?week=${nextWeek}`)).body.orders[mon];
  assert.equal(order.mainId, pierogi.id, 'zamówienie wskazuje na to samo danie po zmianie opisu');

  // Termin: admin zamyka zamówienia → pracownik nie może już zmieniać, admin może
  r = await admin('PUT', `/admin/weeks/${nextWeek}`, { deadline: nowLocal() });
  assert.equal(r.body.week.isOpen, false);
  r = await jan('PUT', '/orders', { weekStart: nextWeek, days: { [mon]: { mainId: kotlet.id } } });
  assert.equal(r.status, 403);
  r = await admin('PUT', '/orders', { weekStart: nextWeek, userId: u10.id, days: { [mon]: { mainId: kotlet.id } } });
  assert.equal(r.status, 200);
  // Przywrócenie terminu domyślnego
  r = await admin('PUT', `/admin/weeks/${nextWeek}`, { deadline: null });
  assert.equal(r.body.week.deadlineIsDefault, true);

  // Miniony tydzień jest zamknięty
  assert.equal((await jan('GET', `/orders?week=${lastWeek}`)).body.canEdit, false);
});

// Musi być ostatni: blokuje logowanie z adresu IP testu.
test('limit nieudanych logowań', async () => {
  const c = client();
  let status;
  for (let i = 0; i < 11 && status !== 429; i++) {
    status = (await c('POST', '/auth/login', { login: 'admin', password: 'zle' })).status;
  }
  assert.equal(status, 429);
  assert.equal((await c('POST', '/auth/login', { login: 'admin', password: 'admin' })).status, 429, 'blokada także dla dobrego hasła');
});
