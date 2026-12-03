import { Router } from 'express';
import { db, tx } from '../db.js';
import { getWeek, menuForDates } from '../menu.js';
import { floorReport } from '../floor-report.js';
import { badRequest, HttpError, optId, reqDate, reqInt, reqWeek } from '../util.js';

const router = Router();

/** Pracownik zamawia dla siebie; admin może wskazać dowolną osobę (np. spóźnialskich po terminie). */
function targetUserId(req, raw) {
  if (raw === undefined || raw === null || raw === '') return req.user.id;
  const id = reqInt(raw, 'użytkownik', 1, Number.MAX_SAFE_INTEGER);
  if (id !== req.user.id && req.user.role !== 'admin') throw new HttpError(403, 'Brak uprawnień.');
  if (!db.prepare('SELECT id FROM users WHERE id = ?').get(id)) throw new HttpError(404, 'Nie ma takiego użytkownika.');
  return id;
}

function loadOrders(userId, week) {
  const rows = db.prepare(`
    SELECT date, main_item_id AS mainId, soup_item_id AS soupId
    FROM orders WHERE user_id = ? AND date BETWEEN ? AND ?`).all(userId, week.days[0], week.days[4]);
  const orders = {};
  for (const r of rows) orders[r.date] = { mainId: r.mainId, soupId: r.soupId };
  return orders;
}

router.get('/menu', (req, res) => {
  const week = getWeek(reqWeek(req.query.week));
  res.json({ week, days: menuForDates(week.days) });
});

/**
 * „Zamówienia innych”: kto co zamówił w danym dniu – tylko na piętrze zalogowanej osoby.
 * Całą firmę widzi admin w raporcie „Na piętro” (/admin/floors).
 */
router.get('/orders/day', (req, res) => {
  const report = floorReport(reqDate(req.query.date));
  const own = report.floors.find((f) => f.floor === req.user.floor);
  // Numer pokoju zostaje tylko w raporcie admina.
  const people = (own?.people ?? []).map(({ room, ...rest }) => rest); // eslint-disable-line no-unused-vars
  res.json({ date: report.date, holiday: report.holiday, floor: req.user.floor, people });
});

router.get('/orders', (req, res) => {
  const week = getWeek(reqWeek(req.query.week));
  const userId = targetUserId(req, req.query.userId);
  res.json({
    week,
    orders: loadOrders(userId, week),
    canEdit: week.isOpen || req.user.role === 'admin',
  });
});

/**
 * Body: { weekStart, userId?, days: { 'RRRR-MM-DD': { mainId, soupId } } }
 * Na dzień: najwyżej jedno danie główne i najwyżej jedna zupa (danie, zupa albo danie + zupa).
 * Dzień bez obu pozycji = brak zamówienia.
 */
router.put('/orders', (req, res) => {
  const week = getWeek(reqWeek(req.body?.weekStart));
  const userId = targetUserId(req, req.body?.userId);
  if (!week.isOpen && req.user.role !== 'admin') {
    throw new HttpError(403, `Termin składania zamówień minął (${week.deadline.replace('T', ' ')}).`);
  }
  const input = req.body?.days;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Brak danych zamówienia.');
  for (const date of Object.keys(input)) {
    if (!week.days.includes(date)) throw badRequest(`Dzień ${date} nie należy do tego tygodnia.`);
  }

  const menu = Object.fromEntries(menuForDates(week.days).map((d) => [d.date, d]));
  const existing = loadOrders(userId, week);

  tx(() => {
    for (const date of week.days) {
      if (!(date in input)) continue;
      const sel = input[date] ?? {};
      const mainId = optId(sel.mainId, 'danie główne');
      const soupId = optId(sel.soupId, 'zupa');
      const current = existing[date] ?? {};
      if ((mainId || soupId) && menu[date].holiday) {
        throw badRequest(`${date} to święto (${menu[date].holiday}) – tego dnia nie zamawiamy obiadów.`);
      }
      // Pozycję już zamówioną przepuszczamy, nawet jeśli admin ją potem wyłączył z menu.
      if (mainId && mainId !== current.mainId && !menu[date].mains.some((m) => m.id === mainId)) {
        throw badRequest(`Wybrane danie główne nie jest dostępne w dniu ${date}.`);
      }
      if (soupId && soupId !== current.soupId && !menu[date].soups.some((s) => s.id === soupId)) {
        throw badRequest(`Wybrana zupa nie jest dostępna w dniu ${date}.`);
      }
      if (!mainId && !soupId) {
        db.prepare('DELETE FROM orders WHERE user_id = ? AND date = ?').run(userId, date);
        // Bez zamówienia nie ma czego oddawać.
        db.prepare('DELETE FROM giveaways WHERE user_id = ? AND date = ?').run(userId, date);
      } else {
        db.prepare(`
          INSERT INTO orders (user_id, date, main_item_id, soup_item_id) VALUES (?, ?, ?, ?)
          ON CONFLICT (user_id, date) DO UPDATE SET
            main_item_id = excluded.main_item_id,
            soup_item_id = excluded.soup_item_id,
            updated_at = datetime('now', 'localtime')`).run(userId, date, mainId, soupId);
      }
    }
  });

  res.json({ orders: loadOrders(userId, week) });
});

export default router;
