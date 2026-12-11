import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function openDatabase() {
  const file = process.env.DB_FILE;
  if (file) return new DatabaseSync(file);
  const dataDir = path.join(__dirname, '..', 'data');
  fs.mkdirSync(dataDir, { recursive: true });
  return new DatabaseSync(path.join(dataDir, 'obiady.db'));
}

export const db = openDatabase();
db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  login         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  first_name    TEXT NOT NULL,
  last_name     TEXT NOT NULL,
  email         TEXT,
  floor         INTEGER NOT NULL DEFAULT 0,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  password_hash TEXT NOT NULL,
  active        INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS suppliers (
  id     INTEGER PRIMARY KEY AUTOINCREMENT,
  name   TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email  TEXT,
  phone  TEXT,
  active INTEGER NOT NULL DEFAULT 1
);

-- Jedna tabela na oba rodzaje menu:
--   weekly – danie na konkretny dzień (date), wklejane co tydzień z maila,
--   fixed  – danie stałe: codziennie (weekday NULL) albo w wybrany dzień tygodnia (1–5),
--            we wszystkie / parzyste / nieparzyste tygodnie ISO.
CREATE TABLE IF NOT EXISTS menu_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  description TEXT NOT NULL,
  category    TEXT NOT NULL CHECK (category IN ('main', 'soup')),
  menu_type   TEXT NOT NULL CHECK (menu_type IN ('fixed', 'weekly')),
  date        TEXT,
  weekday     INTEGER CHECK (weekday IS NULL OR weekday BETWEEN 1 AND 5),
  week_parity TEXT NOT NULL DEFAULT 'all' CHECK (week_parity IN ('all', 'even', 'odd')),
  position    INTEGER NOT NULL DEFAULT 0,
  active      INTEGER NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS idx_menu_items_weekly ON menu_items (menu_type, date);

-- Termin zamówień ustawiony przez admina; brak wiersza = termin domyślny (dates.defaultDeadline).
CREATE TABLE IF NOT EXISTS weeks (
  week_start TEXT PRIMARY KEY,
  deadline   TEXT NOT NULL
);

-- Jeden wiersz na osobę i dzień: najwyżej jedno danie główne i najwyżej jedna zupa.
CREATE TABLE IF NOT EXISTS orders (
  user_id      INTEGER NOT NULL REFERENCES users(id),
  date         TEXT NOT NULL,
  main_item_id INTEGER REFERENCES menu_items(id),
  soup_item_id INTEGER REFERENCES menu_items(id),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  PRIMARY KEY (user_id, date),
  CHECK (main_item_id IS NOT NULL OR soup_item_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_orders_date ON orders (date);

-- Opcja "danie domyślne": dodatkowe porcje zamawiane przez admina poza pracownikami.
CREATE TABLE IF NOT EXISTS default_portions (
  date         TEXT NOT NULL,
  menu_item_id INTEGER NOT NULL REFERENCES menu_items(id),
  quantity     INTEGER NOT NULL CHECK (quantity > 0),
  PRIMARY KEY (date, menu_item_id)
);
`);

// Logowanie e-mailem wymaga, żeby jeden adres należał do jednego konta.
try {
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email COLLATE NOCASE)
           WHERE email IS NOT NULL AND email <> ''`);
} catch {
  console.warn('Uwaga: w bazie są konta ze zdublowanym adresem e-mail – popraw je w panelu „Użytkownicy”.');
}

// Katalog dań: każde danie dostawcy istnieje raz; pozycje menu (menu_items) na konkretne dni wskazują na nie
// przez dish_id. Dzięki temu „Pierogi ruskie” z kolejnych tygodni to to samo danie, a nie nowe.
db.exec(`
CREATE TABLE IF NOT EXISTS dishes (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_id INTEGER NOT NULL REFERENCES suppliers(id),
  category    TEXT NOT NULL CHECK (category IN ('main', 'soup')),
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL,            -- znormalizowana nazwa (małe litery, pojedyncze spacje) do porównań
  created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  UNIQUE (supplier_id, category, name_key)
);

-- „Nie zjem – oddaję”: obiad z czyjegoś zamówienia do wzięcia przez innych; pierwszy chętny go zaklepuje.
CREATE TABLE IF NOT EXISTS giveaways (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL REFERENCES users(id),     -- kto oddaje (zamówienie: orders.user_id + date)
  date       TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed')),
  claimed_by INTEGER REFERENCES users(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  claimed_at TEXT,
  UNIQUE (user_id, date)
);
CREATE INDEX IF NOT EXISTS idx_giveaways_date ON giveaways (date);

-- Obiady „z górki”: nadwyżka dodana przez admina (np. dodatkowe porcje od dostawcy), po jednej porcji na osobę.
CREATE TABLE IF NOT EXISTS surplus_meals (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  date        TEXT NOT NULL,
  description TEXT NOT NULL,
  quantity    INTEGER NOT NULL CHECK (quantity > 0),   -- ile porcji jest do rozdania
  pickup      TEXT NOT NULL,                           -- gdzie odebrać
  note        TEXT,
  created_by  INTEGER REFERENCES users(id),
  created_at  TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);
CREATE INDEX IF NOT EXISTS idx_surplus_date ON surplus_meals (date);
CREATE TABLE IF NOT EXISTS surplus_claims (
  surplus_id INTEGER NOT NULL REFERENCES surplus_meals(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id),
  claimed_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  PRIMARY KEY (surplus_id, user_id)
);
`);
if (!db.prepare('PRAGMA table_info(menu_items)').all().some((c) => c.name === 'dish_id')) {
  db.exec('ALTER TABLE menu_items ADD COLUMN dish_id INTEGER REFERENCES dishes(id)');
}
db.exec('CREATE INDEX IF NOT EXISTS idx_menu_items_dish ON menu_items (dish_id)');
// Obiady przychodzą na piętro, więc numer pokoju nie jest już potrzebny.
if (db.prepare('PRAGMA table_info(users)').all().some((c) => c.name === 'room')) {
  db.exec('ALTER TABLE users DROP COLUMN room');
}

/** Uruchamia fn w transakcji; przy wyjątku wycofuje zmiany. */
export function tx(fn) {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

// Pierwsze uruchomienie: bez konta admina nie da się niczego skonfigurować.
const { n } = db.prepare('SELECT COUNT(*) AS n FROM users').get();
if (n === 0) {
  db.prepare(`INSERT INTO users (login, first_name, last_name, floor, role, password_hash)
              VALUES ('admin', 'Administrator', 'Systemu', 0, 'admin', ?)`)
    .run(bcrypt.hashSync('admin', 10));
  if (!process.env.DB_FILE) {
    console.log('Utworzono konto administratora: login "admin", hasło "admin" – zmień je po zalogowaniu.');
  }
}
