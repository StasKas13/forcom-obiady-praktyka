import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMenuText, isSoup } from './parser.js';

const WEEK = '2026-12-07';

test('rozpoznaje dni, dania i zupy z typowego maila', () => {
  const mail = `Dzień dobry,
przesyłamy menu na przyszły tydzień:

PONIEDZIAŁEK 07.12
1. Shoarma wp. ryż, surówka – 24 zł
2. Kotlet z kurczaka panierowany, ziemniaki
Zupa: ogórkowa z kuleczkami

Wtorek (08.12.2026)
- Bitki wieprzowe w sosie, kopytka
- Lasagne z mielonym mięsem
• Krem z dyni

Środa: Kotlet de Volaille, ziemniaki, surówka
Gołąbki w sosie pomidorowym
Pomidorowa z makaronem

czwartek
Naleśniki z mięsem

Piatek
Dorsz smażony, frytki, surówka 26,50 zł
Rosół z makaronem

Smacznego!
`;
  const { days, warnings } = parseMenuText(mail, WEEK);
  assert.deepEqual(days.map((d) => d.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
  assert.deepEqual(days[0].mains, ['Shoarma wp. ryż, surówka', 'Kotlet z kurczaka panierowany, ziemniaki']);
  assert.deepEqual(days[0].soups, ['Ogórkowa z kuleczkami']);
  assert.deepEqual(days[1].mains, ['Bitki wieprzowe w sosie, kopytka', 'Lasagne z mielonym mięsem']);
  assert.deepEqual(days[1].soups, ['Krem z dyni']);
  assert.deepEqual(days[2].mains, ['Kotlet de Volaille, ziemniaki, surówka', 'Gołąbki w sosie pomidorowym']);
  assert.deepEqual(days[2].soups, ['Pomidorowa z makaronem']);
  assert.deepEqual(days[3].mains, ['Naleśniki z mięsem']);
  assert.deepEqual(days[3].soups, []);
  assert.deepEqual(days[4].mains, ['Dorsz smażony, frytki, surówka']);
  assert.deepEqual(days[4].soups, ['Rosół z makaronem']);
  assert.ok(warnings.some((w) => w.includes('Pominięto')));
});

test('kilka dań w jednej linii i pozycje „codziennie”', () => {
  const mail = `Środa – Kotlet de Volaille, frytki, surówka / Gołąbki w sosie pomidorowym
CZWARTEK: Naleśniki z serem; Pulpety w sosie koperkowym; żurek z jajkiem
Piątek
Ryż/ziemniaki z kurczakiem
Codziennie dostępne: sałatka grecka, wrap z kurczakiem.`;
  const { days, warnings } = parseMenuText(mail, WEEK);
  assert.deepEqual(days[2].mains, ['Kotlet de Volaille, frytki, surówka', 'Gołąbki w sosie pomidorowym']);
  assert.deepEqual(days[3].mains, ['Naleśniki z serem', 'Pulpety w sosie koperkowym']);
  assert.deepEqual(days[3].soups, ['Żurek z jajkiem']);
  assert.deepEqual(days[4].mains, ['Ryż/ziemniaki z kurczakiem'], 'ukośnik bez spacji nie dzieli');
  assert.ok(warnings.some((w) => w.includes('sałatka grecka, wrap z kurczakiem') && w.includes('Stałym menu')));
});

test('nagłówki w postaci samych dat', () => {
  const { days } = parseMenuText('07.12\nPierogi ruskie\n08.12.2026\nPlacki ziemniaczane', WEEK);
  assert.deepEqual(days[0].mains, ['Pierogi ruskie']);
  assert.deepEqual(days[1].mains, ['Placki ziemniaczane']);
});

test('ostrzega, gdy nie ma nagłówków dni', () => {
  const { days, warnings } = parseMenuText('Pierogi\nKotlet', WEEK);
  assert.ok(days.every((d) => d.mains.length === 0));
  assert.match(warnings[0], /Nie znaleziono nagłówków/);
});

test('rozpoznawanie zup', () => {
  assert.ok(isSoup('Zupa ogórkowa'));
  assert.ok(isSoup('Żurek z jajkiem'));
  assert.ok(isSoup('barszcz czerwony'));
  assert.ok(!isSoup('Kotlet schabowy'));
  assert.ok(!isSoup('Pulpety w sosie koperkowym'));
});
