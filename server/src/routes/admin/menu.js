import { Router } from 'express';
import { db, tx } from '../../db.js';
import { itemUsage } from '../../menu.js';
import { parseMenuText } from '../../parser.js';
import { llmStatus, parseMenuWithLLM } from '../../llm-parser.js';
import { weekDays } from '../../dates.js';
import { dishKey, findOrCreateDish } from '../../dishes.js';
import { holidayName } from '../../holidays.js';
import { badRequest, HttpError, reqInt, reqStr, reqWeek, toFlag } from '../../util.js';

const router = Router();

/* ───────────── Stałe menu ───────────── */

const FIXED_SELECT = `
  SELECT m.id, m.supplier_id AS supplierId, s.name AS supplier, m.description, m.category,
         m.weekday, m.week_parity AS weekParity, m.active
  FROM menu_items m JOIN suppliers s ON s.id = m.supplier_id
  WHERE m.menu_type = 'fixed'`;

const fixedJson = (m) => ({ ...m, active: !!m.active });

function readFixed(body) {
  const supplierId = reqInt(body.supplierId, 'dostawca', 1, Number.MAX_SAFE_INTEGER);
  if (!db.prepare('SELECT id FROM suppliers WHERE id = ?').get(supplierId)) throw badRequest('Nie ma takiego dostawcy.');
  const weekday = body.weekday === null || body.weekday === '' || body.weekday === undefined
    ? null : reqInt(body.weekday, 'dzień tygodnia', 1, 5);
  if (!['all', 'even', 'odd'].includes(body.weekParity ?? 'all')) throw badRequest('Nieprawidłowe pole „tygodnie”.');
  return {
    supplierId,
    description: reqStr(body.description, 'opis', 300),
    category: body.category === 'soup' ? 'soup' : 'main',
    weekday,
    weekParity: body.weekParity ?? 'all',
    active: body.active === undefined ? 1 : toFlag(body.active),
  };
}

function getFixed(id) {
  const m = db.prepare(`${FIXED_SELECT} AND m.id = ?`).get(id);
  if (!m) throw new HttpError(404, 'Nie ma takiego dania.');
  return m;
}

router.get('/fixed', (req, res) => {
  const items = db.prepare(`${FIXED_SELECT} ORDER BY s.name COLLATE NOCASE, m.position, m.id`).all();
  res.json({ items: items.map(fixedJson) });
});

router.post('/fixed', (req, res) => {
  const m = readFixed(req.body ?? {});
  const { pos } = db.prepare(`SELECT COALESCE(MAX(position), -1) + 1 AS pos FROM menu_items WHERE menu_type = 'fixed'`).get();
  const dish = findOrCreateDish(m.supplierId, m.category, m.description);
  const { lastInsertRowid } = db.prepare(`
    INSERT INTO menu_items (supplier_id, description, category, menu_type, weekday, week_parity, position, active, dish_id)
    VALUES (?, ?, ?, 'fixed', ?, ?, ?, ?, ?)`)
    .run(m.supplierId, dish.name, m.category, m.weekday, m.weekParity, pos, m.active, dish.id);
  res.status(201).json({ item: fixedJson(getFixed(lastInsertRowid)) });
});

router.put('/fixed/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  getFixed(id);
  const m = readFixed(req.body ?? {});
  const dish = findOrCreateDish(m.supplierId, m.category, m.description);
  db.prepare(`
    UPDATE menu_items SET supplier_id = ?, description = ?, category = ?, weekday = ?, week_parity = ?, active = ?, dish_id = ?
    WHERE id = ?`)
    .run(m.supplierId, dish.name, m.category, m.weekday, m.weekParity, m.active, dish.id, id);
  res.json({ item: fixedJson(getFixed(id)) });
});

router.delete('/fixed/:id', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  getFixed(id);
  if (itemUsage(id) > 0) {
    db.prepare('UPDATE menu_items SET active = 0 WHERE id = ?').run(id);
    return res.json({ deactivated: true });
  }
  db.prepare('DELETE FROM menu_items WHERE id = ?').run(id);
  res.json({ deleted: true });
});

/* ───────────── Zmienne (tygodniowe) menu ───────────── */

/** Rozpoznane menu bez dań na święta (tego dnia nie zamawiamy) + ostrzeżenie, jeśli coś pominięto. */
function withoutHolidays(result) {
  const warnings = [...result.warnings];
  const days = result.days.map((d) => {
    const holiday = holidayName(d.date);
    if (!holiday) return { ...d, holiday: null };
    if (d.mains.length || d.soups.length) warnings.push(`${d.date} to święto (${holiday}) – pominięto dania z tego dnia.`);
    return { ...d, holiday, mains: [], soups: [] };
  });
  return { days, warnings };
}

router.post('/weekly/parse', (req, res) => {
  const weekStart = reqWeek(req.body?.weekStart);
  if (typeof req.body?.text !== 'string' || !req.body.text.trim()) throw badRequest('Wklej treść maila z menu.');
  if (req.body.text.length > 50000) throw badRequest('Tekst jest za długi.');
  res.json(withoutHolidays(parseMenuText(req.body.text, weekStart)));
});

router.get('/weekly/llm-status', async (req, res) => {
  res.json(await llmStatus());
});

router.post('/weekly/parse-ai', async (req, res) => {
  const weekStart = reqWeek(req.body?.weekStart);
  if (typeof req.body?.text !== 'string' || !req.body.text.trim()) throw badRequest('Wklej treść maila z menu.');
  if (req.body.text.length > 50000) throw badRequest('Tekst jest za długi.');
  res.json(withoutHolidays(await parseMenuWithLLM(req.body.text, weekStart)));
});

function weeklyItems(supplierId, date, category) {
  return db.prepare(`
    SELECT id, description FROM menu_items
    WHERE menu_type = 'weekly' AND supplier_id = ? AND date = ? AND category = ?
    ORDER BY position, id`).all(supplierId, date, category);
}

router.get('/weekly', (req, res) => {
  const weekStart = reqWeek(req.query.week);
  const supplierId = reqInt(req.query.supplierId, 'dostawca', 1, Number.MAX_SAFE_INTEGER);
  const days = weekDays(weekStart).map((date) => ({
    date,
    holiday: holidayName(date),
    mains: weeklyItems(supplierId, date, 'main').map((i) => i.description),
    soups: weeklyItems(supplierId, date, 'soup').map((i) => i.description),
  }));
  res.json({ weekStart, supplierId, days });
});

/** Katalog dań dostawcy – podpowiedzi w edytorze menu i statystyka powtórek. */
router.get('/dishes', (req, res) => {
  const supplierId = reqInt(req.query.supplierId, 'dostawca', 1, Number.MAX_SAFE_INTEGER);
  const dishes = db.prepare(`
    SELECT d.id, d.name, d.category,
           COUNT(DISTINCT CASE WHEN m.menu_type = 'weekly' THEN m.date END) AS timesServed,
           MAX(CASE WHEN m.menu_type = 'weekly' THEN m.date END) AS lastServed,
           (SELECT COUNT(*) FROM orders o JOIN menu_items mi ON mi.id IN (o.main_item_id, o.soup_item_id)
            WHERE mi.dish_id = d.id) AS timesOrdered
    FROM dishes d LEFT JOIN menu_items m ON m.dish_id = d.id
    WHERE d.supplier_id = ?
    GROUP BY d.id
    ORDER BY d.name COLLATE NOCASE`).all(supplierId);
  res.json({ dishes });
});

/**
 * Zapisuje menu dostawcy na tydzień. Body: { weekStart, supplierId, days: [{ date, mains: [], soups: [] }] }
 * Każda nazwa jest najpierw szukana w katalogu dań (findOrCreateDish) – powtórka z poprzednich tygodni
 * wskazuje na to samo danie zamiast tworzyć nowe.
 * Istniejące pozycje menu tego dnia są zachowywane (te same id), żeby nie zgubić złożonych już zamówień:
 *  1) pozycja z tym samym daniem zostaje,
 *  2) pozostałe stare pozycje dostają nowe dania po kolei (poprawka literówki),
 *  3) nadmiarowe nowe są dodawane, nadmiarowe stare kasowane – chyba że mają zamówienia.
 */
router.put('/weekly', (req, res) => {
  const weekStart = reqWeek(req.body?.weekStart);
  const supplierId = reqInt(req.body?.supplierId, 'dostawca', 1, Number.MAX_SAFE_INTEGER);
  if (!db.prepare('SELECT id FROM suppliers WHERE id = ?').get(supplierId)) throw badRequest('Nie ma takiego dostawcy.');
  const allowed = weekDays(weekStart);
  const days = Array.isArray(req.body?.days) ? req.body.days : [];

  // Bez pustych pozycji i bez powtórek tego samego dania w jednym dniu.
  const clean = (list) => {
    const seen = new Set();
    return (Array.isArray(list) ? list : [])
      .map((s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, 300) : ''))
      .filter((s) => s && !seen.has(dishKey(s)) && seen.add(dishKey(s)));
  };
  const reused = new Set();
  const created = new Set();

  tx(() => {
    for (const day of days) {
      if (!allowed.includes(day?.date)) throw badRequest(`Dzień ${day?.date} nie należy do tego tygodnia.`);
      const holiday = holidayName(day.date);
      if (holiday && (clean(day.mains).length || clean(day.soups).length)) {
        throw badRequest(`${day.date} to święto (${holiday}) – tego dnia nie ma menu.`);
      }
      for (const [category, list] of [['main', clean(day.mains)], ['soup', clean(day.soups)]]) {
        const existing = weeklyItems(supplierId, day.date, category);
        const assigned = new Array(list.length).fill(null);
        const free = [];
        const used = new Set();
        list.forEach((desc, i) => {
          const match = existing.find((e) => dishKey(e.description) === dishKey(desc) && !used.has(e.id));
          if (match) { assigned[i] = match.id; used.add(match.id); }
        });
        for (const e of existing) if (!used.has(e.id)) free.push(e);
        list.forEach((desc, i) => {
          if (assigned[i] === null && free.length) assigned[i] = free.shift().id;
        });
        for (const e of free) {
          const usage = itemUsage(e.id);
          if (usage > 0) {
            throw new HttpError(409, `Nie można usunąć „${e.description}” (${day.date}) – ma już ${usage} zamówień. `
              + 'Zmień jego opis zamiast go kasować.');
          }
          db.prepare('DELETE FROM menu_items WHERE id = ?').run(e.id);
        }
        list.forEach((desc, i) => {
          const dish = findOrCreateDish(supplierId, category, desc);
          (dish.created ? created : reused).add(dish.id);
          if (assigned[i] !== null) {
            db.prepare('UPDATE menu_items SET description = ?, dish_id = ?, position = ?, active = 1 WHERE id = ?')
              .run(dish.name, dish.id, i, assigned[i]);
          } else {
            db.prepare(`
              INSERT INTO menu_items (supplier_id, description, category, menu_type, date, position, dish_id)
              VALUES (?, ?, ?, 'weekly', ?, ?, ?)`).run(supplierId, dish.name, category, day.date, i, dish.id);
          }
        });
      }
    }
  });

  // reused: dania znane z katalogu (z poprzednich tygodni albo stałego menu); created: nowe w katalogu
  res.json({
    ok: true,
    dishes: { reused: [...reused].filter((id) => !created.has(id)).length, created: created.size },
  });
});

export default router;
