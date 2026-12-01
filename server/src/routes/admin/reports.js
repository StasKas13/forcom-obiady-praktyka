import { Router } from 'express';
import { db } from '../../db.js';
import { getWeek, menuForDates } from '../../menu.js';
import { isLocalDateTime } from '../../dates.js';
import { badRequest, reqDate, reqInt, reqWeek } from '../../util.js';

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
    return { date, people: r?.people ?? 0, mains: r?.mains ?? 0, soups: r?.soups ?? 0 };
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

/* ───────────── Na piętro ───────────── */

router.get('/floors', (req, res) => {
  const date = reqDate(req.query.date);
  const rows = db.prepare(`
    SELECT u.floor, u.room, u.first_name AS firstName, u.last_name AS lastName,
           m.description AS main, ms.name AS mainSupplier,
           s.description AS soup, ss.name AS soupSupplier
    FROM orders o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN menu_items m ON m.id = o.main_item_id
    LEFT JOIN suppliers ms ON ms.id = m.supplier_id
    LEFT JOIN menu_items s ON s.id = o.soup_item_id
    LEFT JOIN suppliers ss ON ss.id = s.supplier_id
    WHERE o.date = ?
    ORDER BY u.floor, u.last_name COLLATE NOCASE, u.first_name COLLATE NOCASE`).all(date);

  const floors = [];
  for (const r of rows) {
    let f = floors.find((x) => x.floor === r.floor);
    if (!f) {
      f = { floor: r.floor, people: [], dishes: [], mains: 0, soups: 0 };
      floors.push(f);
    }
    f.people.push({ firstName: r.firstName, lastName: r.lastName, room: r.room, main: r.main, soup: r.soup });
    for (const [desc, supplier, category] of [[r.main, r.mainSupplier, 'main'], [r.soup, r.soupSupplier, 'soup']]) {
      if (!desc) continue;
      f[category === 'main' ? 'mains' : 'soups']++;
      const dish = f.dishes.find((d) => d.description === desc && d.supplier === supplier);
      if (dish) dish.count++;
      else f.dishes.push({ description: desc, supplier, category, count: 1 });
    }
  }
  floors.forEach((f) => f.dishes.sort((a, b) => (a.category === b.category ? b.count - a.count : a.category === 'main' ? -1 : 1)));
  res.json({
    date,
    floors,
    totals: {
      people: rows.length,
      mains: floors.reduce((n, f) => n + f.mains, 0),
      soups: floors.reduce((n, f) => n + f.soups, 0),
    },
  });
});

export default router;
