import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './db.js';
import { loadUser, requireAdmin, requireAuth } from './auth.js';
import { HttpError } from './util.js';
import { linkUnlinkedMenuItems } from './dishes.js';
import giveawaysRoutes from './routes/giveaways.js';
import surplusRoutes from './routes/admin/surplus.js';
import authRoutes from './routes/auth.js';
import orderRoutes from './routes/orders.js';
import usersRoutes from './routes/admin/users.js';
import suppliersRoutes from './routes/admin/suppliers.js';
import menuRoutes from './routes/admin/menu.js';
import reportsRoutes from './routes/admin/reports.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  // Stare pozycje menu (sprzed katalogu dań) i dane demo łączymy z katalogiem przy starcie.
  const linked = linkUnlinkedMenuItems();
  if (linked > 0 && !process.env.DB_FILE) console.log(`Połączono ${linked} pozycji menu z katalogiem dań.`);

  const app = express();
  // Tunel / reverse proxy łączy się z localhost i przekazuje prawdziwe IP oraz protokół (https).
  app.set('trust proxy', 'loopback');
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'same-origin',
    });
    next();
  });
  app.use(express.json({ limit: '1mb' }));
  app.use(loadUser);

  app.use('/api/auth', authRoutes);
  app.use('/api/admin/users', requireAdmin, usersRoutes);
  app.use('/api/admin/suppliers', requireAdmin, suppliersRoutes);
  app.use('/api/admin/menu', requireAdmin, menuRoutes);
  app.use('/api/admin/surplus', requireAdmin, surplusRoutes);
  app.use('/api/admin', requireAdmin, reportsRoutes);
  app.use('/api/giveaways', requireAuth, giveawaysRoutes);
  app.use('/api', requireAuth, orderRoutes);
  app.use('/api', (req, res) => res.status(404).json({ error: 'Nie znaleziono.' }));

  // Po `npm run build` serwer podaje też gotowy frontend – wtedy wystarczy jeden proces.
  const dist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(dist, 'index.html'));
    });
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    // HttpError to komunikaty pisane dla użytkownika – także 502/503 (np. problem z API Anthropic).
    if (err instanceof HttpError || (err.status && err.status < 500)) {
      return res.status(err.status).json({ error: err.message, ...(err.code && { code: err.code }) });
    }
    if (String(err.message).includes('UNIQUE constraint failed')) {
      const what = err.message.includes('users.login') ? 'Ten login jest już zajęty.'
        : err.message.includes('users.email') ? 'Ten adres e-mail jest już przypisany do innego konta.'
          : 'Taka nazwa już istnieje.';
      return res.status(409).json({ error: what });
    }
    console.error(err);
    res.status(500).json({ error: 'Błąd serwera.' });
  });

  return app;
}
