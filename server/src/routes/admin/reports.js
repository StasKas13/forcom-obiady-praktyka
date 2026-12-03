import { Router } from 'express';
import { db } from '../../db.js';
import { getWeek, menuForDates } from '../../menu.js';
import { floorReport } from '../../floor-report.js';
import { holidayName } from '../../holidays.js';
import { addDays, isLocalDateTime } from '../../dates.js';
import { buildSupplierWorkbook, exportSuppliers } from '../../export.js';
import { badRequest, HttpError, reqDate, reqInt, reqWeek } from '../../util.js';

const router = Router();

/* ───────────── Termin zamówień ───────────── */

/** Body: { deadline: 'RRRR-MM-DDTHH:MM' } albo { deadline: null } = powrót do terminu domyślnego. */
router.put('/weeks/:weekStart', (req, res) => {
  const weekStart = reqWeek(req.params.weekStart);
  const { deadline } = req.body ?? {};
  if (deadline === null) {
    db.prepare('DELETE FROM weeks WHERE week_start = ?').run(weekStart);
  } else {
    if (!isLocalDateTime(deadline)) throw badRequest('Podaj datę i godzinę zamknięcia zamówień.');
    db.prepare(`INSERT INTO weeks (week_start, deadline) VALUES (?, ?)
                ON CONFLICT (week_start) DO UPDATE SET deadline = excluded.deadline`).run(weekStart, deadline);
  }
  res.json({ week: getWeek(weekStart) });
});

/* ───────────── Stan zamówień ───────────── */

router.get('/status', (req, res) => {
  const week = getWeek(reqWeek(req.query.week));
  const [from, to] = [week.days[0], week.days[4]];
  const users = db.prepare(`
    SELECT id, first_name AS firstName, last_name AS lastName, email, floor, room FROM users
    WHERE active = 1 ORDER BY last_name COLLATE NOCASE, first_name COLLATE NOCASE`).all();
  const ordered = new Set(db.prepare('SELECT DISTINCT user_id AS id FROM orders WHERE date BETWEEN ? AND ?')
    .all(from, to).map((r) => r.id));
  const perDayRows = db.prepare(`
    SELECT date, COUNT(*) AS people,
           SUM(main_item_id IS NOT NULL) AS mains, SUM(soup_item_id IS NOT NULL) AS soups
    FROM orders WHERE date BETWEEN ? AND ? GROUP BY date`).all(from, to);
  const perDay = week.days.map((date) => {
    const r = perDayRows.find((x) => x.date === date);
    return { date, holiday: holidayName(date), people: r?.people ?? 0, mains: r?.mains ?? 0, soups: r?.soups ?? 0 };
  });
  const notOrdered = users.filter((u) => !ordered.has(u.id));
  res.json({
    week,
    totalActive: users.length,
    orderedCount: users.length - notOrdered.length,
    notOrdered,
    perDay,
  });
});

/* ───────────── Podsumowanie dla dostawców ───────────── */

router.get('/summary', (req, res) => {
  const week = getWeek(reqWeek(req.query.week));
  const [from, to] = [week.days[0], week.days[4]];
  const counts = db.prepare(`
    SELECT date, item_id AS itemId, COUNT(*) AS qty FROM (
      SELECT date, main_item_id AS item_id FROM orders WHERE date BETWEEN ? AND ? AND main_item_id IS NOT NULL
      UNION ALL
      SELECT date, soup_item_id FROM orders WHERE date BETWEEN ? AND ? AND soup_item_id IS NOT NULL
    ) GROUP BY date, item_id`).all(from, to, from, to);
  const extras = db.prepare(`
    SELECT date, menu_item_id AS itemId, quantity FROM default_portions WHERE date BETWEEN ? AND ?`).all(from, to);

  const itemIds = [...new Set([...counts, ...extras].map((r) => r.itemId))];
  const items = new Map(itemIds.length === 0 ? [] : db.prepare(`
    SELECT m.id, m.description, m.category, s.id AS supplierId, s.name AS supplier, s.email AS supplierEmail
    FROM menu_items m JOIN suppliers s ON s.id = m.supplier_id
    WHERE m.id IN (${itemIds.map(() => '?').join(',')})`).all(...itemIds).map((i) => [i.id, i]));

  const suppliers = new Map();
  const add = (date, itemId, field, qty) => {
    const item = items.get(itemId);
    if (!suppliers.has(item.supplierId)) {
      suppliers.set(item.supplierId, {
        id: item.supplierId, name: item.supplier, email: item.supplierEmail, total: 0,
        days: week.days.map((d) => ({ date: d, total: 0, items: [] })),
      });
    }
    const sup = suppliers.get(item.supplierId);
    const day = sup.days.find((d) => d.date === date);
    let row = day.items.find((r) => r.itemId === itemId);
    if (!row) {
      row = { itemId, description: item.description, category: item.category, ordered: 0, extra: 0, total: 0 };
      day.items.push(row);
    }
    row[field] += qty;
    row.total += qty;
    day.total += qty;
    sup.total += qty;
  };
  counts.forEach((r) => add(r.date, r.itemId, 'ordered', r.qty));
  extras.forEach((r) => add(r.date, r.itemId, 'extra', r.quantity));

  const list = [...suppliers.values()].sort((a, b) => a.name.localeCompare(b.name, 'pl'));
  for (const s of list) {
    for (const d of s.days) {
      d.items.sort((a, b) => (a.category === b.category ? b.total - a.total : a.category === 'main' ? -1 : 1));
    }
  }
  res.json({
    week,
    suppliers: list,
    defaultPortions: extras.map((e) => ({ ...e, description: items.get(e.itemId).description, supplier: items.get(e.itemId).supplier }))
      .sort((a, b) => a.date.localeCompare(b.date)),
  });
});

/* ───────────── Danie domyślne (opcja) ───────────── */

/** Body: { date, menuItemId, quantity } – quantity 0 usuwa wpis. */
router.put('/default-portions', (req, res) => {
  const date = reqDate(req.body?.date);
  const itemId = reqInt(req.body?.menuItemId, 'danie', 1, Number.MAX_SAFE_INTEGER);
  const quantity = reqInt(req.body?.quantity, 'ilość', 0, 999);
  if (quantity === 0) {
    db.prepare('DELETE FROM default_portions WHERE date = ? AND menu_item_id = ?').run(date, itemId);
    return res.json({ ok: true });
  }
  const [day] = menuForDates([date]);
  if (![...day.mains, ...day.soups].some((i) => i.id === itemId)) {
    throw badRequest('To danie nie jest dostępne w wybranym dniu.');
  }
  db.prepare(`INSERT INTO default_portions (date, menu_item_id, quantity) VALUES (?, ?, ?)
              ON CONFLICT (date, menu_item_id) DO UPDATE SET quantity = excluded.quantity`).run(date, itemId, quantity);
  res.json({ ok: true });
});

/* ───────────── Eksport do Excela ───────────── */

function exportRange(query) {
  const from = reqDate(query.from, 'data „od”');
  const to = reqDate(query.to, 'data „do”');
  if (to < from) throw badRequest('Data „do” nie może być wcześniejsza niż „od”.');
  if (addDays(from, 92) < to) throw badRequest('Maksymalnie 3 miesiące w jednym pliku.');
  return { from, to };
}

/** GET /admin/export/suppliers?from&to → dostawcy z porcjami w okresie (po jednym pliku na dostawcę). */
router.get('/export/suppliers', (req, res) => {
  const { from, to } = exportRange(req.query);
  res.json({ suppliers: exportSuppliers(from, to) });
});

/** GET /admin/export?supplierId&from&to → plik .xlsx dla dostawcy: arkusz na dzień, Danie | Ilość | Piętro. */
router.get('/export', async (req, res) => {
  const { from, to } = exportRange(req.query);
  const supplierId = reqInt(req.query.supplierId, 'dostawca', 1, Number.MAX_SAFE_INTEGER);
  const result = await buildSupplierWorkbook(supplierId, from, to);
  if (!result) throw new HttpError(404, 'Nie ma takiego dostawcy.');
  const base = `zamowienie_${result.supplier.name}_${from}_${to}`;
  const ascii = base.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L')
    .replace(/[^A-Za-z0-9._-]+/g, '_');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="${ascii}.xlsx"; filename*=UTF-8''${encodeURIComponent(`${base}.xlsx`)}`);
  await result.workbook.xlsx.write(res);
  res.end();
});

/* ───────────── Na piętro ───────────── */

router.get('/floors', (req, res) => {
  res.json(floorReport(reqDate(req.query.date)));
});

export default router;
