import { Router } from 'express';
import { db } from '../../db.js';
import { HttpError, optStr, reqInt, reqStr, toFlag } from '../../util.js';
import { deleteOrphanDishes } from '../../dishes.js';

const router = Router();

const SELECT = `
  SELECT s.id, s.name, s.email, s.phone, s.active,
         (SELECT COUNT(*) FROM menu_items m WHERE m.supplier_id = s.id) AS itemCount
  FROM suppliers s`;

const toJson = (s) => ({ ...s, active: !!s.active });

function readSupplier(body) {
  return {
    name: reqStr(body.name, 'nazwa', 100),
    email: optStr(body.email, 'email', 200),
    phone: optStr(body.phone, 'telefon', 50),
    active: body.active === undefined ? 1 : toFlag(body.active),
  };
}

function getSupplier(id) {
  const s = db.prepare(`${SELECT} WHERE s.id = ?`).get(id);
  if (!s) throw new HttpError(404, 'Nie ma takiego dostawcy.');
  return s;
}

router.get('/', (req, res) => {
  res.json({ suppliers: db.prepare(`${SELECT} ORDER BY s.name COLLATE NOCASE`).all().map(toJson) });
});

router.post('/', (req, res) => {
  const s = readSupplier(req.body ?? {});
  const { lastInsertRowid } = db.prepare('INSERT INTO suppliers (name, email, phone, active) VALUES (?, ?, ?, ?)')
    .run(s.name, s.email, s.phone, s.active);
  res.status(201).json({ supplier: toJson(getSupplier(lastInsertRowid)) });
});

router.put('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  getSupplier(id);
  const s = readSupplier(req.body ?? {});
  db.prepare('UPDATE suppliers SET name = ?, email = ?, phone = ?, active = ? WHERE id = ?')
    .run(s.name, s.email, s.phone, s.active, id);
  res.json({ supplier: toJson(getSupplier(id)) });
});

router.delete('/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  const s = getSupplier(id);
  if (s.itemCount > 0) {
    throw new HttpError(409, 'Dostawca ma dania w menu – zamiast usuwać, oznacz go jako nieaktywnego.');
  }
  deleteOrphanDishes(id); // katalog dań tego dostawcy, na które nic już nie wskazuje
  db.prepare('DELETE FROM suppliers WHERE id = ?').run(id);
  res.json({ deleted: true });
});

export default router;
