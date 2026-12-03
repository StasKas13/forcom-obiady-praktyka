// Katalog dań (powtórki = to samo danie) i „Nie zjem – oddaję” (obiady do wzięcia).
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, mondayOf, nowLocal, today } from './dates.js';

process.env.DB_FILE = ':memory:';
const { createApp } = await import('./app.js');
const { db } = await import('./db.js');
const { dishKey } = await import('./dishes.js');

let server;
let base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => server.close());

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

// Obiady do oddania: najbliższy dzień roboczy od dziś (w weekend – poniedziałek) i jego tydzień.
const giveDay = [0, 1, 2].map((n) => addDays(today(), n)).find((d) => new Date(`${d}T12:00`).getDay() % 6 !== 0);
const thisWeek = mondayOf(giveDay);
const week2 = addDays(mondayOf(today()), 7 + (thisWeek > mondayOf(today()) ? 7 : 0));
const week3 = addDays(thisWeek, 14);
let admin;
let supplierId;

test('klucz dania ignoruje wielkość liter, spacje i kropkę na końcu', () => {
  assert.equal(dishKey('  Pierogi   ruskie.'), dishKey('pierogi ruskie'));
  assert.equal(dishKey('Kotlet,ziemniaki'), dishKey('kotlet, ziemniaki'));
  assert.notEqual(dishKey('Pierogi ruskie'), dishKey('Pierogi z mięsem'));
});

test('powtórzone danie wskazuje na ten sam rekord w katalogu', async () => {
  admin = client();
  await admin('POST', '/auth/login', { login: 'admin', password: 'admin' });
  supplierId = (await admin('POST', '/admin/suppliers', { name: 'Bistro' })).body.supplier.id;

  let r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: week2, supplierId,
    days: [{ date: week2, mains: ['Pierogi ruskie', 'Kotlet schabowy'], soups: ['Żurek'] }],
  });
  assert.deepEqual(r.body.dishes, { reused: 0, created: 3 });

  // Kolejny tydzień: inna pisownia tego samego dania + jedno nowe
  r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: week3, supplierId,
    days: [{ date: week3, mains: ['  pierogi  RUSKIE.', 'Gulasz'], soups: ['żurek'] }],
  });
  assert.deepEqual(r.body.dishes, { reused: 2, created: 1 });

  const rows = db.prepare(`SELECT date, description, dish_id FROM menu_items WHERE category = 'main' ORDER BY date, position`).all();
  const pierogi = rows.filter((x) => dishKey(x.description) === dishKey('Pierogi ruskie'));
  assert.equal(pierogi.length, 2, 'dwie pozycje menu (dwa dni)…');
  assert.equal(pierogi[0].dish_id, pierogi[1].dish_id, '…ale jedno danie');
  assert.equal(pierogi[1].description, 'Pierogi ruskie', 'nazwa z katalogu (pierwsza pisownia)');
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dishes').get().n, 4);

  // To samo danie dwa razy w jednym dniu → jedna pozycja
  r = await admin('PUT', '/admin/menu/weekly', {
    weekStart: week3, supplierId, days: [{ date: addDays(week3, 1), mains: ['Gulasz', 'gulasz'], soups: [] }],
  });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM menu_items WHERE date = ?').get(addDays(week3, 1)).n, 1);

  // Stałe menu też korzysta z katalogu
  await admin('POST', '/admin/menu/fixed', { supplierId, description: 'kotlet schabowy', category: 'main' });
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM dishes').get().n, 4, 'bez nowego dania');

  // Katalog ze statystyką powtórek
  const dishes = (await admin('GET', `/admin/menu/dishes?supplierId=${supplierId}`)).body.dishes;
  const p = dishes.find((d) => d.name === 'Pierogi ruskie');
  assert.equal(p.timesServed, 2);
  assert.equal(p.lastServed, week3);
});

test('stare pozycje menu (bez dish_id) łączą się z katalogiem przy starcie', async () => {
  db.prepare(`INSERT INTO menu_items (supplier_id, description, category, menu_type, date, position)
              VALUES (?, 'PIEROGI RUSKIE', 'main', 'weekly', ?, 5)`).run(supplierId, addDays(week3, 2));
  const { linkUnlinkedMenuItems } = await import('./dishes.js');
  assert.equal(linkUnlinkedMenuItems(), 1);
  const row = db.prepare('SELECT dish_id, description FROM menu_items WHERE date = ? AND position = 5').get(addDays(week3, 2));
  const pierogiId = db.prepare(`SELECT id FROM dishes WHERE name = 'Pierogi ruskie'`).get().id;
  assert.equal(row.dish_id, pierogiId);
  assert.equal(row.description, 'Pierogi ruskie');
});

test('„Nie zjem – oddaję” → do wzięcia → zaklepany', async () => {
  const mk = (login, floor) => admin('POST', '/admin/users', { login, firstName: login, lastName: 'Test', floor, room: `${floor}01`, password: 'haslo123' });
  await mk('giver', 10);
  await mk('taker', 3);
  await mk('late', 5);
  const giver = client(); await giver('POST', '/auth/login', { login: 'giver', password: 'haslo123' });
  const taker = client(); await taker('POST', '/auth/login', { login: 'taker', password: 'haslo123' });
  const late = client(); await late('POST', '/auth/login', { login: 'late', password: 'haslo123' });

  // Obiad na dziś w tym tygodniu (otwieramy tydzień na chwilę, żeby móc zamówić)
  const day = giveDay;
  await admin('PUT', `/admin/weeks/${thisWeek}`, { deadline: `${addDays(thisWeek, 7)}T12:00` });
  await admin('PUT', '/admin/menu/weekly', { weekStart: thisWeek, supplierId, days: [{ date: day, mains: ['Pierogi ruskie'], soups: ['Żurek'] }] });
  const menuDay = (await giver('GET', `/menu?week=${thisWeek}`)).body.days.find((d) => d.date === day);
  await giver('PUT', '/orders', { weekStart: thisWeek, days: { [day]: { mainId: menuDay.mains[0].id, soupId: menuDay.soups[0].id } } });

  // Dopóki zamówienia są otwarte – nie oddajemy, tylko zmieniamy zamówienie
  let r = await giver('POST', '/giveaways', { date: day });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /jeszcze otwarte/);

  await admin('PUT', `/admin/weeks/${thisWeek}`, { deadline: nowLocal() }); // po terminie
  assert.equal((await taker('POST', '/giveaways', { date: day })).status, 404, 'bez zamówienia nie ma czego oddać');
  r = await giver('POST', '/giveaways', { date: day });
  assert.equal(r.status, 201);
  const id = r.body.giveaway.id;
  assert.equal((await giver('POST', '/giveaways', { date: day })).status, 409, 'drugi raz nie');

  // Inni widzą obiad do wzięcia (z miejscem odbioru), oddający widzi go u siebie
  let list = (await taker('GET', '/giveaways')).body;
  assert.equal(list.available.length, 1);
  assert.deepEqual(
    { main: list.available[0].main, soup: list.available[0].soup, floor: list.available[0].giver.floor },
    { main: 'Pierogi ruskie', soup: 'Żurek', floor: 10 },
  );
  list = (await giver('GET', '/giveaways')).body;
  assert.equal(list.available.length, 0);
  assert.equal(list.mine[0].status, 'available');
  assert.equal((await giver('POST', `/giveaways/${id}/claim`)).status, 400, 'nie można zaklepać własnego');

  // Zaklepanie: pierwszy wygrywa
  r = await taker('POST', `/giveaways/${id}/claim`);
  assert.equal(r.status, 200);
  assert.equal(r.body.giveaway.status, 'claimed');
  assert.equal(r.body.giveaway.claimer.firstName, 'taker');
  r = await late('POST', `/giveaways/${id}/claim`);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /szybszy/);

  assert.equal((await late('GET', '/giveaways')).body.available.length, 0, 'zaklepany znika z „do wzięcia”');
  assert.equal((await taker('GET', '/giveaways')).body.claimedByMe[0].giver.firstName, 'giver');
  list = (await giver('GET', '/giveaways')).body;
  assert.equal(list.mine[0].status, 'claimed');
  assert.equal(list.mine[0].claimer.firstName, 'taker');
  assert.equal((await giver('DELETE', `/giveaways/${id}`)).status, 409, 'zaklepanego nie da się cofnąć');

  // Raport „Na piętro”: komu przekazano obiad
  const floors = (await admin('GET', `/admin/floors?date=${day}`)).body.floors;
  const g = floors.find((f) => f.floor === 10).people[0];
  assert.deepEqual(g.giveaway, { status: 'claimed', claimedBy: 'taker Test (piętro 3)' });
});

test('„Jednak jem” – wycofanie przed zaklepaniem', async () => {
  const giver = client(); await giver('POST', '/auth/login', { login: 'giver', password: 'haslo123' });
  const day = giveDay;
  // nowy obiad (inny dzień nie musi istnieć – używamy dzisiejszego po skasowaniu poprzedniego oddania)
  db.prepare('DELETE FROM giveaways').run();
  const r = await giver('POST', '/giveaways', { date: day });
  assert.equal(r.status, 201);
  assert.equal((await giver('DELETE', `/giveaways/${r.body.giveaway.id}`)).status, 200);
  assert.equal((await giver('GET', '/giveaways')).body.mine.length, 0);
});

test('obiady z górki: admin dodaje, pracownicy zaklepują po jednej porcji', async () => {
  const mk = (login, floor) => admin('POST', '/admin/users', { login, firstName: login, lastName: 'Górka', floor, password: 'haslo123' });
  await mk('g1', 1); await mk('g2', 2); await mk('g3', 3);
  const [u1, u2, u3] = await Promise.all(['g1', 'g2', 'g3'].map(async (l) => {
    const c = client(); await c('POST', '/auth/login', { login: l, password: 'haslo123' }); return c;
  }));

  // Tylko admin dodaje; nie na miniony dzień
  const body = { date: giveDay, description: 'Pierogi ruskie', quantity: 2, pickup: 'Kuchnia, piętro 0', note: 'nadwyżka od Bistro' };
  assert.equal((await u1('POST', '/admin/surplus', body)).status, 403);
  assert.equal((await admin('POST', '/admin/surplus', { ...body, date: addDays(today(), -1) })).status, 400);
  const id = (await admin('POST', '/admin/surplus', body)).body.id;

  // Widać u wszystkich (niezależnie od piętra)
  let s = (await u3('GET', '/giveaways')).body.surplus.find((x) => x.id === id);
  assert.deepEqual({ d: s.description, q: s.quantity, r: s.remaining, p: s.pickup, me: s.claimedByMe }, { d: 'Pierogi ruskie', q: 2, r: 2, p: 'Kuchnia, piętro 0', me: false });
  assert.equal(s.claimers, undefined, 'pracownik nie widzi listy nazwisk');

  // Zaklepywanie: po jednej porcji na osobę, do wyczerpania
  assert.equal((await u1('POST', `/giveaways/surplus/${id}/claim`)).body.surplus.remaining, 1);
  assert.equal((await u1('POST', `/giveaways/surplus/${id}/claim`)).status, 409, 'druga porcja dla tej samej osoby – nie');
  assert.equal((await u2('POST', `/giveaways/surplus/${id}/claim`)).body.surplus.remaining, 0);
  const r = await u3('POST', `/giveaways/surplus/${id}/claim`);
  assert.equal(r.status, 409);
  assert.match(r.body.error, /rozdane/);

  // Admin widzi, kto zaklepał; nie zmniejszy liczby porcji poniżej zaklepanych
  const adminView = (await admin('GET', '/admin/surplus')).body.surplus.find((x) => x.id === id);
  assert.deepEqual(adminView.claimers, ['g1 Górka (piętro 1)', 'g2 Górka (piętro 2)']);
  assert.equal((await admin('PUT', `/admin/surplus/${id}`, { ...body, quantity: 1 })).status, 400);

  // Rezygnacja zwalnia porcję dla kolejnej osoby
  assert.equal((await u1('DELETE', `/giveaways/surplus/${id}/claim`)).status, 200);
  assert.equal((await u3('POST', `/giveaways/surplus/${id}/claim`)).status, 200);
  assert.equal((await u3('GET', '/giveaways')).body.surplus.find((x) => x.id === id).claimedByMe, true);

  // Usunięcie przez admina znika u wszystkich
  assert.equal((await admin('DELETE', `/admin/surplus/${id}`)).status, 200);
  assert.equal((await u2('GET', '/giveaways')).body.surplus.some((x) => x.id === id), false);
});

test('święta państwowe: brak menu, nie da się zamówić ani dodać menu / górki', async () => {
  const { holidayName } = await import('./holidays.js');
  // Najbliższe święto w dzień roboczy, co najmniej tydzień od dziś (żeby jego tydzień był jeszcze przed nami)
  let hol = addDays(today(), 7);
  while (!holidayName(hol) || [0, 6].includes(new Date(`${hol}T12:00`).getDay())) hol = addDays(hol, 1);
  const week = mondayOf(hol);
  const normal = [0, 1, 2, 3, 4].map((i) => addDays(week, i)).find((d) => !holidayName(d));
  await admin('PUT', `/admin/weeks/${week}`, { deadline: '2099-01-01T12:00' }); // tydzień otwarty

  // Admin nie wpisze menu na święto; zwykły dzień w tym tygodniu – tak
  let r = await admin('PUT', '/admin/menu/weekly', { weekStart: week, supplierId, days: [{ date: hol, mains: ['Pierogi ruskie'], soups: [] }] });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /święto/);
  r = await admin('PUT', '/admin/menu/weekly', { weekStart: week, supplierId, days: [{ date: normal, mains: ['Pierogi ruskie'], soups: [] }] });
  assert.equal(r.status, 200);
  const adminWeek = (await admin('GET', `/admin/menu/weekly?week=${week}&supplierId=${supplierId}`)).body.days;
  assert.equal(adminWeek.find((d) => d.date === hol).holiday, holidayName(hol));

  // Rozpoznawanie maila pomija dania na święto (z ostrzeżeniem)
  const dayWords = ['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek'];
  const holWord = dayWords[(new Date(`${hol}T12:00`).getDay() + 6) % 7];
  r = await admin('POST', '/admin/menu/weekly/parse', { weekStart: week, text: `${holWord}\nGulasz wołowy` });
  const parsedHol = r.body.days.find((d) => d.date === hol);
  assert.deepEqual(parsedHol.mains, []);
  assert.ok(r.body.warnings.some((w) => w.includes('święto')));

  // Pracownik: w menu święto bez dań (także stałych), zamówienie odrzucone
  const emp = client();
  await emp('POST', '/auth/login', { login: 'g1', password: 'haslo123' });
  const menu = (await emp('GET', `/menu?week=${week}`)).body.days;
  const holDay = menu.find((d) => d.date === hol);
  assert.equal(holDay.holiday, holidayName(hol));
  assert.deepEqual([holDay.mains.length, holDay.soups.length], [0, 0]);
  const anyMain = menu.find((d) => d.date === normal).mains[0];
  r = await emp('PUT', '/orders', { weekStart: week, days: { [hol]: { mainId: anyMain.id } } });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /święto/);
  assert.equal((await emp('PUT', '/orders', { weekStart: week, days: { [normal]: { mainId: anyMain.id } } })).status, 200);

  // Górka na święto – nie
  r = await admin('POST', '/admin/surplus', { date: hol, description: 'x', quantity: 1, pickup: 'kuchnia' });
  assert.equal(r.status, 400);
  assert.match(r.body.error, /święto/);
});

test('eksport: osobny plik dla dostawcy, bez danych osobowych, kolumny Danie | Ilość | Piętro', async () => {
  const ExcelJS = (await import('exceljs')).default;
  const { holidayName } = await import('./holidays.js');
  const week = addDays(mondayOf(today()), 7 * 6); // daleki tydzień – nie koliduje z innymi testami
  const [day1, day2] = [0, 1, 2, 3, 4].map((i) => addDays(week, i)).filter((d) => !holidayName(d));
  await admin('PUT', `/admin/weeks/${week}`, { deadline: '2099-01-01T12:00' });
  const other = (await admin('POST', '/admin/suppliers', { name: 'Kuchnia Inna' })).body.supplier.id;
  await admin('PUT', '/admin/menu/weekly', { weekStart: week, supplierId, days: [
    { date: day1, mains: ['Pierogi ruskie'], soups: ['Żurek'] }, { date: day2, mains: ['Gulasz'], soups: [] }] });
  await admin('PUT', '/admin/menu/weekly', { weekStart: week, supplierId: other, days: [{ date: day1, mains: ['Schabowy'], soups: [] }] });
  await admin('POST', '/admin/users', { login: 'ex1', firstName: 'Ewelina', lastName: 'Tajemnicza', email: 'ewelina@forcom.com.pl', floor: 4, room: '401', password: 'haslo123' });
  await admin('POST', '/admin/users', { login: 'ex2', firstName: 'Olgierd', lastName: 'Sekretny', floor: 9, room: '905', password: 'haslo123' });
  const menu = (await admin('GET', `/menu?week=${week}`)).body.days;
  const d1 = menu.find((d) => d.date === day1);
  const d2 = menu.find((d) => d.date === day2);
  const id = (list, name) => list.find((m) => m.description === name).id;
  const order = async (login, days) => {
    const c = client(); await c('POST', '/auth/login', { login, password: 'haslo123' });
    await c('PUT', '/orders', { weekStart: week, days });
  };
  await order('ex1', { [day1]: { mainId: id(d1.mains, 'Pierogi ruskie'), soupId: id(d1.soups, 'Żurek') }, [day2]: { mainId: id(d2.mains, 'Gulasz') } });
  await order('ex2', { [day1]: { mainId: id(d1.mains, 'Pierogi ruskie') } });

  // Lista dostawców z porcjami w okresie
  const range = `from=${week}&to=${addDays(week, 4)}`;
  const list = (await admin('GET', `/admin/export/suppliers?${range}`)).body.suppliers;
  assert.deepEqual(list.map((s) => [s.name, s.portions]), [['Bistro', 4]], 'Kuchnia Inna bez zamówień – pomijana');
  const emp = client(); await emp('POST', '/auth/login', { login: 'ex1', password: 'haslo123' });
  assert.equal((await emp('GET', `/admin/export/suppliers?${range}`)).status, 403);

  // Plik dostawcy
  const login = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ login: 'admin', password: 'admin' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const res = await fetch(`${base}/admin/export?supplierId=${supplierId}&${range}`, { headers: { Cookie: cookie } });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /filename="zamowienie_Bistro_/);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await res.arrayBuffer()));
  assert.equal(wb.worksheets.length, 2, 'arkusz na każdy dzień z porcjami');

  const sheet = (d) => wb.worksheets.find((w) => w.name.endsWith(`${d.slice(8, 10)}.${d.slice(5, 7)}`));
  const rows = (ws) => ws.getSheetValues().filter(Boolean).map((r) => r.slice(1));
  assert.deepEqual(rows(sheet(day1)), [
    ['Danie', 'Ilość', 'Piętro'],
    ['Pierogi ruskie', 1, 4],
    ['Żurek', 1, 4],
    ['Pierogi ruskie', 1, 9],
  ]);
  assert.deepEqual(rows(sheet(day2)), [['Danie', 'Ilość', 'Piętro'], ['Gulasz', 1, 4]]);

  // Żadnych danych osobowych w pliku
  const everything = wb.worksheets.flatMap((w) => w.getSheetValues().flat()).filter((v) => v != null).map(String).join(' ');
  for (const secret of ['Ewelina', 'Tajemnicza', 'Olgierd', 'Sekretny', 'ewelina@', '401', '905', 'ex1']) {
    assert.ok(!everything.includes(secret), `w pliku nie może być „${secret}”`);
  }
});
