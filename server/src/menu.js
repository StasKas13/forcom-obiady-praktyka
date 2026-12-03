import { db } from './db.js';
import { defaultDeadline, isoWeekNumber, nowLocal, weekDays, weekdayOf } from './dates.js';
import { holidayName } from './holidays.js';

export function getWeek(weekStart) {
  const row = db.prepare('SELECT deadline FROM weeks WHERE week_start = ?').get(weekStart);
  const deadline = row ? row.deadline : defaultDeadline(weekStart);
  return {
    weekStart,
    days: weekDays(weekStart),
    deadline,
    deadlineIsDefault: !row,
    isOpen: nowLocal() < deadline,
  };
}

export function isFixedAvailable(item, date) {
  if (item.weekday && item.weekday !== weekdayOf(date)) return false;
  if (item.weekParity === 'all') return true;
  const even = isoWeekNumber(date) % 2 === 0;
  return item.weekParity === 'even' ? even : !even;
}

const ITEM_COLUMNS = `
  m.id, m.description, m.category, m.menu_type AS menuType, m.date, m.weekday,
  m.week_parity AS weekParity, s.id AS supplierId, s.name AS supplier`;

/**
 * Dania do wyboru w podane dni: menu tygodniowe z danego dnia + pasujące dania stałe,
 * tylko aktywne pozycje aktywnych dostawców.
 */
export function menuForDates(dates) {
  if (dates.length === 0) return [];
  const weekly = db.prepare(`
    SELECT ${ITEM_COLUMNS}
    FROM menu_items m JOIN suppliers s ON s.id = m.supplier_id
    WHERE m.menu_type = 'weekly' AND m.active = 1 AND s.active = 1
      AND m.date IN (${dates.map(() => '?').join(',')})
    ORDER BY s.name COLLATE NOCASE, m.position, m.id`).all(...dates);
  const fixed = db.prepare(`
    SELECT ${ITEM_COLUMNS}
    FROM menu_items m JOIN suppliers s ON s.id = m.supplier_id
    WHERE m.menu_type = 'fixed' AND m.active = 1 AND s.active = 1
    ORDER BY s.name COLLATE NOCASE, m.position, m.id`).all();

  return dates.map((date) => {
    // Święto państwowe: nie zamawiamy – brak dań do wyboru (także stałych).
    const holiday = holidayName(date);
    if (holiday) return { date, holiday, mains: [], soups: [] };
    const items = [
      ...weekly.filter((i) => i.date === date),
      ...fixed.filter((i) => isFixedAvailable(i, date)),
    ].map((i) => ({
      id: i.id,
      description: i.description,
      category: i.category,
      supplierId: i.supplierId,
      supplier: i.supplier,
      fixed: i.menuType === 'fixed',
    }));
    return {
      date,
      holiday: null,
      mains: items.filter((i) => i.category === 'main'),
      soups: items.filter((i) => i.category === 'soup'),
    };
  });
}

/** Ile zamówień / porcji domyślnych wskazuje na danie – takiego dania nie wolno skasować. */
export function itemUsage(itemId) {
  const { orders } = db.prepare(
    'SELECT COUNT(*) AS orders FROM orders WHERE main_item_id = ? OR soup_item_id = ?',
  ).get(itemId, itemId);
  const { portions } = db.prepare(
    'SELECT COUNT(*) AS portions FROM default_portions WHERE menu_item_id = ?',
  ).get(itemId);
  return orders + portions;
}
