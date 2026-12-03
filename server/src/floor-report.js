import { db } from './db.js';
import { holidayName } from './holidays.js';

const sortDishes = (list) => list.sort((a, b) => (a.category === b.category ? b.count - a.count : a.category === 'main' ? -1 : 1));

/**
 * Zamówienia z jednego dnia pogrupowane po piętrach – dla raportu „Na piętro” (admin)
 * i strony „Zamówienia innych” (wszyscy). Bez e-maili i innych danych kontaktowych.
 */
export function floorReport(date) {
  const rows = db.prepare(`
    SELECT u.id AS userId, u.floor, u.room, u.first_name AS firstName, u.last_name AS lastName,
           o.main_item_id AS mainId, o.soup_item_id AS soupId,
           m.description AS main, ms.name AS mainSupplier,
           s.description AS soup, ss.name AS soupSupplier,
           g.status AS giveawayStatus, cu.first_name AS claimerFirst, cu.last_name AS claimerLast, cu.floor AS claimerFloor
    FROM orders o
    JOIN users u ON u.id = o.user_id
    LEFT JOIN menu_items m ON m.id = o.main_item_id
    LEFT JOIN suppliers ms ON ms.id = m.supplier_id
    LEFT JOIN menu_items s ON s.id = o.soup_item_id
    LEFT JOIN suppliers ss ON ss.id = s.supplier_id
    LEFT JOIN giveaways g ON g.user_id = o.user_id AND g.date = o.date
    LEFT JOIN users cu ON cu.id = g.claimed_by
    WHERE o.date = ?
    ORDER BY u.floor, u.last_name COLLATE NOCASE, u.first_name COLLATE NOCASE`).all(date);

  const floors = [];
  for (const r of rows) {
    let f = floors.find((x) => x.floor === r.floor);
    if (!f) {
      f = { floor: r.floor, people: [], dishes: [], mains: 0, soups: 0 };
      floors.push(f);
    }
    f.people.push({
      userId: r.userId, firstName: r.firstName, lastName: r.lastName, room: r.room,
      mainId: r.mainId, main: r.main, mainSupplier: r.mainSupplier,
      soupId: r.soupId, soup: r.soup, soupSupplier: r.soupSupplier,
      // „Nie zjem – oddaję”: available = czeka na chętnego, claimed = ktoś zaklepał (odbiera z tego piętra)
      giveaway: r.giveawayStatus
        ? {
          status: r.giveawayStatus,
          claimedBy: r.claimerFirst ? `${r.claimerFirst} ${r.claimerLast} (piętro ${r.claimerFloor})` : null,
        }
        : null,
    });
    for (const [desc, supplier, category] of [[r.main, r.mainSupplier, 'main'], [r.soup, r.soupSupplier, 'soup']]) {
      if (!desc) continue;
      f[category === 'main' ? 'mains' : 'soups']++;
      const dish = f.dishes.find((d) => d.description === desc && d.supplier === supplier);
      if (dish) dish.count++;
      else f.dishes.push({ description: desc, supplier, category, count: 1 });
    }
  }
  floors.forEach((f) => sortDishes(f.dishes));
  return {
    date,
    holiday: holidayName(date),
    floors,
    totals: {
      people: rows.length,
      mains: floors.reduce((n, f) => n + f.mains, 0),
      soups: floors.reduce((n, f) => n + f.soups, 0),
    },
  };
}
