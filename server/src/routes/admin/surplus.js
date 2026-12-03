// Admin: obiady „z górki” – dodawanie, zmiana liczby porcji, usuwanie.
import { Router } from 'express';
import { db } from '../../db.js';
import { today } from '../../dates.js';
import { getSurplus, listSurplus } from '../../surplus.js';
import { holidayName } from '../../holidays.js';
import { badRequest, HttpError, optStr, reqDate, reqInt, reqStr } from '../../util.js';

const router = Router();

function readSurplus(body) {
  const date = reqDate(body.date);
  if (date < today()) throw badRequest('Nie można dodać obiadów na dzień, który już minął.');
  const holiday = holidayName(date);
  if (holiday) throw badRequest(`${date} to święto (${holiday}) – tego dnia nie wydajemy obiadów.`);
  return {
    date,
    description: reqStr(body.description, 'danie', 300),
    quantity: reqInt(body.quantity, 'liczba porcji', 1, 500),
    pickup: reqStr(body.pickup, 'miejsce odbioru', 200),
    note: optStr(body.note, 'notatka', 500),
  };
}

router.get('/', (req, res) => {
  res.json({ surplus: listSurplus({ from: today(), userId: req.user.id, withClaimers: true }) });
});

router.post('/', (req, res) => {
  const s = readSurplus(req.body ?? {});
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO surplus_meals (date, description, quantity, pickup, note, created_by) VALUES (?, ?, ?, ?, ?, ?)`)
    .run(s.date, s.description, s.quantity, s.pickup, s.note, req.user.id);
  res.status(201).json({ id: Number(lastInsertRowid) });
});

router.put('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  const current = getSurplus(id);
  if (!current) throw new HttpError(404, 'Nie ma takiej pozycji.');
  const s = readSurplus(req.body ?? {});
  if (s.quantity < current.claimed) {
    throw badRequest(`Zaklepano już ${current.claimed} porcji – liczba porcji nie może być mniejsza.`);
  }
  db.prepare('UPDATE surplus_meals SET date = ?, description = ?, quantity = ?, pickup = ?, note = ? WHERE id = ?')
    .run(s.date, s.description, s.quantity, s.pickup, s.note, id);
  res.json({ ok: true });
});

/** Usunięcie (np. pomyłka) – razem z zaklepaniami. */
router.delete('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  if (!getSurplus(id)) throw new HttpError(404, 'Nie ma takiej pozycji.');
  db.prepare('DELETE FROM surplus_claims WHERE surplus_id = ?').run(id);
  db.prepare('DELETE FROM surplus_meals WHERE id = ?').run(id);
  res.json({ deleted: true });
});

export default router;
