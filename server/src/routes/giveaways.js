// „Nie zjem – oddaję”: obiad z czyjegoś zamówienia trafia do puli „do wzięcia”, pierwszy chętny go zaklepuje.
// Zamówienie zostaje na osobie oddającej (dostawca przywozi je na jej piętro) – zmienia się tylko, kto je zje.
import { Router } from 'express';
import { db, tx } from '../db.js';
import { getWeek } from '../menu.js';
import { getSurplus, listSurplus } from '../surplus.js';
import { mondayOf, today } from '../dates.js';
import { badRequest, HttpError, reqDate, reqInt } from '../util.js';

const router = Router();

const SELECT = `
  SELECT g.id, g.date, g.status, g.created_at AS createdAt, g.claimed_at AS claimedAt,
         gu.id AS giverId, gu.first_name AS giverFirst, gu.last_name AS giverLast, gu.floor AS giverFloor, gu.room AS giverRoom,
         cu.id AS claimerId, cu.first_name AS claimerFirst, cu.last_name AS claimerLast, cu.floor AS claimerFloor,
         m.description AS main, s.description AS soup
  FROM giveaways g
  JOIN orders o ON o.user_id = g.user_id AND o.date = g.date
  JOIN users gu ON gu.id = g.user_id
  LEFT JOIN users cu ON cu.id = g.claimed_by
  LEFT JOIN menu_items m ON m.id = o.main_item_id
  LEFT JOIN menu_items s ON s.id = o.soup_item_id`;

const toJson = (r) => ({
  id: r.id,
  date: r.date,
  status: r.status,
  main: r.main,
  soup: r.soup,
  createdAt: r.createdAt,
  claimedAt: r.claimedAt,
  giver: { id: r.giverId, firstName: r.giverFirst, lastName: r.giverLast, floor: r.giverFloor, room: r.giverRoom },
  claimer: r.claimerId
    ? { id: r.claimerId, firstName: r.claimerFirst, lastName: r.claimerLast, floor: r.claimerFloor }
    : null,
});

function getGiveaway(id) {
  const row = db.prepare(`${SELECT} WHERE g.id = ?`).get(id);
  if (!row) throw new HttpError(404, 'Nie ma takiego obiadu do wzięcia (mógł zostać wycofany).');
  return row;
}

/**
 * Wszystko, co dotyczy zalogowanej osoby, od dziś wzwyż:
 *  available   – obiady innych do wzięcia,
 *  mine        – moje oddane obiady (czekające albo już zaklepane),
 *  claimedByMe – obiady, które zaklepałem.
 */
router.get('/', (req, res) => {
  const me = req.user.id;
  const rows = db.prepare(`${SELECT} WHERE g.date >= ? ORDER BY g.date, g.created_at`).all(today()).map(toJson);
  res.json({
    available: rows.filter((g) => g.status === 'available' && g.giver.id !== me),
    mine: rows.filter((g) => g.giver.id === me),
    claimedByMe: rows.filter((g) => g.claimer?.id === me),
    // obiady z górki (admin): ile porcji zostało i czy już zaklepałem
    surplus: listSurplus({ from: today(), userId: me }),
  });
});

/* ───────────── Obiady z górki: po jednej porcji na osobę ───────────── */

router.post('/surplus/:id/claim', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  tx(() => {
    const s = getSurplus(id);
    if (!s) throw new HttpError(404, 'Tych obiadów już nie ma na liście.');
    if (s.date < today()) throw badRequest('Te obiady były na dzień, który już minął.');
    if (db.prepare('SELECT 1 FROM surplus_claims WHERE surplus_id = ? AND user_id = ?').get(id, req.user.id)) {
      throw new HttpError(409, 'Masz już zaklepaną porcję z tej górki.');
    }
    if (s.claimed >= s.quantity) throw new HttpError(409, 'Wszystkie porcje są już rozdane.');
    db.prepare('INSERT INTO surplus_claims (surplus_id, user_id) VALUES (?, ?)').run(id, req.user.id);
  });
  res.json({ surplus: listSurplus({ from: today(), userId: req.user.id }).find((s) => s.id === id) });
});

/** Rezygnacja – porcja wraca do puli. */
router.delete('/surplus/:id/claim', (req, res) => {
  const id = reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER);
  const { changes } = db.prepare('DELETE FROM surplus_claims WHERE surplus_id = ? AND user_id = ?').run(id, req.user.id);
  if (!changes) throw new HttpError(404, 'Nie masz zaklepanej porcji z tej górki.');
  res.json({ deleted: true });
});

/** Body: { date } – oddaję swój obiad z tego dnia. */
router.post('/', (req, res) => {
  const date = reqDate(req.body?.date);
  if (date < today()) throw badRequest('Nie można oddać obiadu z dnia, który już minął.');
  const order = db.prepare('SELECT 1 FROM orders WHERE user_id = ? AND date = ?').get(req.user.id, date);
  if (!order) throw new HttpError(404, 'Nie masz zamówienia na ten dzień.');
  if (getWeek(mondayOf(date)).isOpen) {
    throw badRequest('Zamówienia na ten tydzień są jeszcze otwarte – zamiast oddawać obiad, po prostu zmień albo usuń zamówienie na ten dzień.');
  }
  if (db.prepare('SELECT 1 FROM giveaways WHERE user_id = ? AND date = ?').get(req.user.id, date)) {
    throw new HttpError(409, 'Ten obiad jest już oddany.');
  }
  const { lastInsertRowid } = db.prepare('INSERT INTO giveaways (user_id, date) VALUES (?, ?)').run(req.user.id, date);
  res.status(201).json({ giveaway: toJson(getGiveaway(lastInsertRowid)) });
});

/** „Jednak jem” – wycofanie, dopóki nikt nie zaklepał. */
router.delete('/:id', (req, res) => {
  const g = getGiveaway(reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER));
  if (g.giverId !== req.user.id) throw new HttpError(403, 'To nie Twój obiad.');
  if (g.status === 'claimed') {
    throw new HttpError(409, `Obiad zaklepał(a) już ${g.claimerFirst} ${g.claimerLast} – nie można go cofnąć. Odezwij się do tej osoby.`);
  }
  db.prepare('DELETE FROM giveaways WHERE id = ? AND status = ?').run(g.id, 'available');
  res.json({ deleted: true });
});

/** „Biorę” – kto pierwszy, ten lepszy (warunek status = 'available' w jednym UPDATE). */
router.post('/:id/claim', (req, res) => {
  const g = getGiveaway(reqInt(req.params.id, 'id', 1, Number.MAX_SAFE_INTEGER));
  if (g.giverId === req.user.id) throw badRequest('To Twój obiad – nie możesz go zaklepać.');
  if (g.date < today()) throw badRequest('Ten obiad był na dzień, który już minął.');
  const { changes } = db.prepare(`
    UPDATE giveaways SET status = 'claimed', claimed_by = ?, claimed_at = datetime('now', 'localtime')
    WHERE id = ? AND status = 'available'`).run(req.user.id, g.id);
  if (changes === 0) throw new HttpError(409, 'Ktoś był szybszy – ten obiad jest już zaklepany.');
  res.json({ giveaway: toJson(getGiveaway(g.id)) });
});

export default router;
