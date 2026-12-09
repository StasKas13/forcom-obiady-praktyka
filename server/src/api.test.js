import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { addDays, mondayOf, nowLocal, today } from './dates.js';

process.env.DB_FILE = ':memory:';
// Lista dozwolonych e-maili dla testu rejestracji (BOM, komentarz, wielkie litery i spacje celowo).
const allowedFile = path.join(os.tmpdir(), `obiady-test-maile-${process.pid}.txt`);
fs.writeFileSync(allowedFile, '﻿# komentarz\nnowy.pracownik@forcom.com.pl\n\n   DRUGI@Forcom.com.pl  \n# wylaczony@forcom.com.pl\ntrzeci@forcom.com.pl\n');
process.env.ALLOWED_EMAILS_FILE = allowedFile;
const { createApp } = await import('./app.js');

let server;
let base;
before(async () => {
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => {
  server.close();
  for (const f of [allowedFile, `${allowedFile}.bak`]) fs.rmSync(f, { force: true });
});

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

  // Zamówienia innych: pracownik widzi tylko swoje piętro, bez e-maili i pokojów
  r = await ola('GET', `/orders/day?date=${mon}`); // ola: piętro 10, tak jak jan
  assert.equal(r.status, 200);
  assert.equal(r.body.floor, 10);
  assert.deepEqual(r.body.people.map((p) => p.firstName).sort(), ['jan', 'ola']);
  assert.equal(r.body.people.find((p) => p.firstName === 'jan').main, 'Pierogi');
  // „Też to biorę” (karty): ola kopiuje zamówienie jana zwykłym zapisem zamówienia, po id dań z tej odpowiedzi
  const janOrder = r.body.people.find((p) => p.firstName === 'jan');
  assert.equal((await ola('PUT', '/orders', { weekStart: nextWeek, days: { [mon]: { mainId: janOrder.mainId, soupId: janOrder.soupId } } })).status, 200);
  assert.equal((await ola('GET', `/orders?week=${nextWeek}`)).body.orders[mon].mainId, pierogi.id);
  assert.ok(r.body.people.every((p) => !('email' in p) && !('room' in p)), 'bez e-maili i pokojów');
  const ewa = client();
  await ewa('POST', '/auth/login', { login: 'ewa', password: 'haslo123' });
  r = await ewa('GET', `/orders/day?date=${mon}`); // ewa: piętro 8 – zamówień z 10. piętra nie widzi
  assert.equal(r.body.floor, 8);
  assert.deepEqual(r.body.people, []);
  assert.ok(!('floors' in r.body), 'brak danych z innych pięter w odpowiedzi');
  assert.equal((await client()('GET', `/orders/day?date=${mon}`)).status, 401, 'tylko dla zalogowanych');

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

test('pierwsze logowanie e-mailem z listy dozwolonych', async () => {
  const c = client();
  const EMAIL = 'nowy.pracownik@forcom.com.pl';
  const form = { email: EMAIL, firstName: 'Nowy', lastName: 'Pracownik', floor: 7, room: '701', password: 'tajne123' };

  // Adres z listy bez konta → frontend dostaje sygnał „pierwsze logowanie”
  let r = await c('POST', '/auth/login', { login: EMAIL, password: 'cokolwiek' });
  assert.equal(r.status, 401);
  assert.equal(r.body.code, 'FIRST_LOGIN');

  // Logowanie adresem spoza listy mówi wprost, że trzeba poprosić o dopisanie (a nie „złe hasło”)
  r = await c('POST', '/auth/login', { login: 'wylaczony@forcom.com.pl', password: 'x' });
  assert.equal(r.status, 401);
  assert.match(r.body.error, /nie ma na liście/);

  // Adres spoza listy (także zakomentowany) nie może założyć konta
  r = await c('POST', '/auth/register', { ...form, email: 'obcy@gmail.com' });
  assert.equal(r.status, 403);
  r = await c('POST', '/auth/register', { ...form, email: 'wylaczony@forcom.com.pl' });
  assert.equal(r.status, 403);
  // Piętro jest wymagane
  r = await c('POST', '/auth/register', { ...form, floor: '' });
  assert.equal(r.status, 400);

  // Rejestracja: konto „zwykłe”, od razu zalogowane
  r = await c('POST', '/auth/register', form);
  assert.equal(r.status, 201);
  assert.equal(r.body.user.role, 'user');
  assert.equal(r.body.user.floor, 7);
  assert.equal(r.body.user.email, EMAIL);
  assert.equal((await c('GET', '/auth/me')).body.user.email, EMAIL);

  // Drugi raz się nie da
  assert.equal((await client()('POST', '/auth/register', form)).status, 409);

  // Logowanie e-mailem (wielkość liter bez znaczenia) i hasłem
  const c2 = client();
  assert.equal((await c2('POST', '/auth/login', { login: 'Nowy.Pracownik@Forcom.com.pl', password: 'tajne123' })).status, 200);
  assert.equal((await c2('POST', '/auth/login', { login: EMAIL, password: 'zle-haslo' })).status, 401);

  // Adres z wielkimi literami i spacjami w pliku też działa
  r = await client()('POST', '/auth/register', { ...form, email: 'drugi@forcom.com.pl' });
  assert.equal(r.status, 201);

  // Admin widzi listę i to, kto jeszcze nie założył konta
  const admin = client();
  await admin('POST', '/auth/login', { login: 'admin', password: 'admin' });
  r = await admin('GET', '/admin/users/allowed-emails');
  assert.equal(r.body.count, 3);
  assert.deepEqual(r.body.withoutAccount, ['trzeci@forcom.com.pl']);
});

test('import listy dozwolonych e-maili z pliku .txt (podgląd, dopisanie, zastąpienie)', async () => {
  const admin = client();
  await admin('POST', '/auth/login', { login: 'admin', password: 'admin' });
  const before = fs.readFileSync(allowedFile, 'utf8');
  const file = 'Nowa Osoba <nowa.osoba@forcom.com.pl>; drugi@forcom.com.pl\nsmieci bez adresu\n';

  // Tylko admin
  const emp = client();
  await emp('POST', '/auth/login', { login: 'drugi@forcom.com.pl', password: 'tajne123' });
  assert.equal((await emp('POST', '/admin/users/allowed-emails/import', { text: file })).status, 403);

  // Podgląd: nic się nie zmienia w pliku
  let r = await admin('POST', '/admin/users/allowed-emails/import', { text: file, mode: 'merge', dryRun: true });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.found, r.body.added, r.body.alreadyOnList, r.body.invalidCount], [2, 1, 1, 1]);
  assert.deepEqual(r.body.invalid, ['smieci bez adresu']);
  assert.equal(fs.readFileSync(allowedFile, 'utf8'), before, 'podgląd nie zmienia pliku');

  // Dopisanie: stare wpisy i komentarze zostają, nowy adres na końcu, kopia .bak
  r = await admin('POST', '/admin/users/allowed-emails/import', { text: file, mode: 'merge' });
  assert.equal(r.body.total, 4);
  const merged = fs.readFileSync(allowedFile, 'utf8');
  assert.ok(merged.startsWith(before.replace(/^﻿/, '').replace(/\n?$/, '\n')), 'dotychczasowa treść bez zmian');
  assert.ok(merged.trimEnd().endsWith('nowa.osoba@forcom.com.pl'));
  assert.ok(fs.existsSync(`${allowedFile}.bak`));
  // nowa osoba z importu może od razu założyć konto
  r = await client()('POST', '/auth/register', { email: 'nowa.osoba@forcom.com.pl', firstName: 'Nowa', lastName: 'Osoba', floor: 2, password: 'tajne123' });
  assert.equal(r.status, 201);

  // Zastąpienie: podgląd mówi, ile adresów zniknie; po imporcie lista = tylko adresy z pliku
  r = await admin('POST', '/admin/users/allowed-emails/import', { text: 'tylko.ja@forcom.com.pl', mode: 'replace', dryRun: true });
  assert.deepEqual([r.body.added, r.body.removed], [1, 4]);
  r = await admin('POST', '/admin/users/allowed-emails/import', { text: 'tylko.ja@forcom.com.pl', mode: 'replace' });
  assert.equal(r.body.total, 1);
  assert.equal((await admin('GET', '/admin/users/allowed-emails')).body.count, 1);

  // Pusty plik / bez adresów
  assert.equal((await admin('POST', '/admin/users/allowed-emails/import', { text: 'brak adresow' })).status, 400);

  fs.writeFileSync(allowedFile, before); // przywrócenie listy dla kolejnych testów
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
