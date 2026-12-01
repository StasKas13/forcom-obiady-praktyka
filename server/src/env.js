// Wczytuje server/.env (np. ANTHROPIC_API_KEY), jeśli istnieje. Zmienne ustawione w systemie mają pierwszeństwo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
