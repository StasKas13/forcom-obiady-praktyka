// Obiady „z górki” – wspólne zapytania dla pracowników (zaklepywanie) i admina (zarządzanie).
import { db } from './db.js';

/** Wiersze z liczbą zaklepanych porcji; withClaimers – imiona osób (dla admina). */
export function listSurplus({ from, userId, withClaimers = false }) {
  const rows = db.prepare(`
    SELECT s.id, s.date, s.description, s.quantity, s.pickup, s.note,
           (SELECT COUNT(*) FROM surplus_claims c WHERE c.surplus_id = s.id) AS claimed,
           EXISTS (SELECT 1 FROM surplus_claims c WHERE c.surplus_id = s.id AND c.user_id = ?) AS claimedByMe
    FROM surplus_meals s
    WHERE s.date >= ?
    ORDER BY s.date, s.created_at`).all(userId, from);
  return rows.map((r) => ({
    ...r,
    claimedByMe: !!r.claimedByMe,
    remaining: Math.max(0, r.quantity - r.claimed),
    ...(withClaimers && {
      claimers: db.prepare(`
        SELECT u.first_name || ' ' || u.last_name || ' (piętro ' || u.floor || ')' AS name
        FROM surplus_claims c JOIN users u ON u.id = c.user_id
        WHERE c.surplus_id = ? ORDER BY c.claimed_at`).all(r.id).map((x) => x.name),
    }),
  }));
}

export function getSurplus(id) {
  return db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM surplus_claims c WHERE c.surplus_id = s.id) AS claimed
    FROM surplus_meals s WHERE s.id = ?`).get(id);
}
