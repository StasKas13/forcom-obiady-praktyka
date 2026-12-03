import { db } from './db.js';

const sortDishes = (list) => list.sort((a, b) => (a.category === b.category ? b.count - a.count : a.category === 'main' ? -1 : 1));

/**
 * Zamówienia z jednego dnia pogrupowane po piętrach – dla raportu „Na piętro” (admin)
 * i strony „Zamówienia innych” (wszyscy). Bez e-maili i innych danych kontaktowych.
 */
export function floorReport(date) {
  const rows = db.prepare(`
    SELECT u.id AS userId, u.floor, u.room, u.first_name AS firstName, u.last_name AS lastName,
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
    f.people.push({
      userId: r.userId, firstName: r.firstName, lastName: r.lastName, room: r.room,
      main: r.main, mainSupplier: r.mainSupplier, soup: r.soup, soupSupplier: r.soupSupplier,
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
    floors,
    totals: {
      people: rows.length,
      mains: floors.reduce((n, f) => n + f.mains, 0),
      soups: floors.reduce((n, f) => n + f.soups, 0),
    },
  };
}
