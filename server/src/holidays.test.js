import test from 'node:test';
import assert from 'node:assert/strict';
import { easterSunday, holidayName } from './holidays.js';

test('data Wielkanocy', () => {
  assert.equal(easterSunday(2024), '2024-03-31');
  assert.equal(easterSunday(2025), '2025-04-20');
  assert.equal(easterSunday(2026), '2026-04-05');
  assert.equal(easterSunday(2027), '2027-03-28');
});

test('święta stałe i ruchome', () => {
  assert.equal(holidayName('2026-11-11'), 'Narodowe Święto Niepodległości');
  assert.equal(holidayName('2027-01-06'), 'Trzech Króli');
  assert.equal(holidayName('2026-04-06'), 'Poniedziałek Wielkanocny');
  assert.equal(holidayName('2026-06-04'), 'Boże Ciało');
  assert.equal(holidayName('2026-12-24'), 'Wigilia Bożego Narodzenia');
  assert.equal(holidayName('2024-12-24'), null, 'Wigilia wolna dopiero od 2025 r.');
  assert.equal(holidayName('2026-12-03'), null);
  assert.equal(holidayName('2026-04-07'), null);
});
