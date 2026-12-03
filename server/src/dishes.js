// Katalog dań: jedno danie dostawcy = jeden rekord w `dishes`, pozycje menu na dni wskazują na nie (dish_id).
import { db } from './db.js';

/** Klucz do porównań: „ Pierogi  ruskie.” i „pierogi ruskie” to to samo danie. */
export function dishKey(name) {
  return String(name)
    .normalize('NFC')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/[\s.]+$/, '')
    .trim();
}

const cleanName = (name) => String(name).replace(/\s+/g, ' ').trim();

/**
 * Zwraca istniejące danie (ta sama nazwa po normalizacji, ten sam dostawca i rodzaj) albo tworzy nowe.
 * name w wyniku to nazwa z katalogu – przy powtórce zostaje pisownia z pierwszego wystąpienia.
 */
export function findOrCreateDish(supplierId, category, name) {
  const key = dishKey(name);
  const found = db.prepare('SELECT id, name FROM dishes WHERE supplier_id = ? AND category = ? AND name_key = ?')
    .get(supplierId, category, key);
  if (found) return { id: found.id, name: found.name, created: false };
  const n = cleanName(name);
  const { lastInsertRowid } = db.prepare('INSERT INTO dishes (supplier_id, category, name, name_key) VALUES (?, ?, ?, ?)')
    .run(supplierId, category, n, key);
  return { id: Number(lastInsertRowid), name: n, created: true };
}

/** Łączy z katalogiem pozycje menu bez dish_id (stare dane sprzed katalogu, dane demo). Zwraca liczbę połączonych. */
export function linkUnlinkedMenuItems() {
  const rows = db.prepare('SELECT id, supplier_id, category, description FROM menu_items WHERE dish_id IS NULL').all();
  const update = db.prepare('UPDATE menu_items SET dish_id = ?, description = ? WHERE id = ?');
  for (const r of rows) {
    const dish = findOrCreateDish(r.supplier_id, r.category, r.description);
    update.run(dish.id, dish.name, r.id);
  }
  return rows.length;
}

/** Usuwa z katalogu dania dostawcy, na które nie wskazuje już żadna pozycja menu (np. przed usunięciem dostawcy). */
export function deleteOrphanDishes(supplierId) {
  db.prepare(`DELETE FROM dishes WHERE supplier_id = ?
              AND id NOT IN (SELECT dish_id FROM menu_items WHERE dish_id IS NOT NULL)`).run(supplierId);
}
