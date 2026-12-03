// Eksport zamówień do Excela – osobny plik dla każdego dostawcy, bez danych osobowych.
// Każdy dzień okresu to osobny arkusz z trzema kolumnami: Danie | Ilość | Piętro.
import ExcelJS from 'exceljs';
import { db } from './db.js';
import { weekdayOf } from './dates.js';

const DAY = ['', 'poniedziałek', 'wtorek', 'środa', 'czwartek', 'piątek', 'sobota', 'niedziela'];
const EXTRA_FLOOR = 'dodatkowe porcje'; // porcje zamówione przez admina, bez przypisanego piętra

/** Porcje dostawcy w okresie: dzień, danie, piętro, ilość (zamówienia pracowników + dodatkowe porcje). */
function supplierPortions(supplierId, from, to) {
  const rows = db.prepare(`
    SELECT date, dish, floor, COUNT(*) AS quantity FROM (
      SELECT o.date, m.description AS dish, u.floor
      FROM orders o JOIN users u ON u.id = o.user_id JOIN menu_items m ON m.id = o.main_item_id
      WHERE o.date BETWEEN ? AND ? AND m.supplier_id = ?
      UNION ALL
      SELECT o.date, m.description, u.floor
      FROM orders o JOIN users u ON u.id = o.user_id JOIN menu_items m ON m.id = o.soup_item_id
      WHERE o.date BETWEEN ? AND ? AND m.supplier_id = ?
    )
    GROUP BY date, dish, floor`).all(from, to, supplierId, from, to, supplierId);
  const extras = db.prepare(`
    SELECT p.date, m.description AS dish, p.quantity
    FROM default_portions p JOIN menu_items m ON m.id = p.menu_item_id
    WHERE p.date BETWEEN ? AND ? AND m.supplier_id = ?`).all(from, to, supplierId);
  return [...rows, ...extras.map((e) => ({ ...e, floor: EXTRA_FLOOR }))];
}

/** Dostawcy, którzy mają jakiekolwiek porcje w okresie (do przycisków w panelu). */
export function exportSuppliers(from, to) {
  const suppliers = db.prepare('SELECT id, name FROM suppliers ORDER BY name COLLATE NOCASE').all();
  return suppliers
    .map((s) => ({ ...s, portions: supplierPortions(s.id, from, to).reduce((n, r) => n + r.quantity, 0) }))
    .filter((s) => s.portions > 0);
}

/** Plik dla jednego dostawcy: arkusz na każdy dzień z porcjami, kolumny Danie | Ilość | Piętro. */
export async function buildSupplierWorkbook(supplierId, from, to) {
  const supplier = db.prepare('SELECT id, name FROM suppliers WHERE id = ?').get(supplierId);
  if (!supplier) return null;
  const rows = supplierPortions(supplierId, from, to);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Forcom Obiad';
  wb.created = new Date();

  const dates = [...new Set(rows.map((r) => r.date))].sort();
  for (const date of dates) {
    // Nazwa arkusza: „poniedziałek 07.12” (bez znaków niedozwolonych w Excelu)
    const ws = wb.addWorksheet(`${DAY[weekdayOf(date)]} ${date.slice(8, 10)}.${date.slice(5, 7)}`, {
      views: [{ state: 'frozen', ySplit: 1 }],
    });
    ws.columns = [
      { header: 'Danie', key: 'dish', width: 45 },
      { header: 'Ilość', key: 'quantity', width: 8 },
      { header: 'Piętro', key: 'floor', width: 18 },
    ];
    ws.getRow(1).font = { bold: true };
    rows
      .filter((r) => r.date === date)
      .sort((a, b) => (typeof a.floor === 'number' ? a.floor : Infinity) - (typeof b.floor === 'number' ? b.floor : Infinity)
        || a.dish.localeCompare(b.dish, 'pl'))
      .forEach((r) => ws.addRow({ dish: r.dish, quantity: r.quantity, floor: r.floor }));
  }
  if (dates.length === 0) wb.addWorksheet('Brak zamówień').addRow(['Brak zamówień w wybranym okresie.']);
  return { workbook: wb, supplier };
}
