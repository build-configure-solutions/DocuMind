import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import { dirname, resolve } from 'path';

let currentDir = process.cwd();
try {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    currentDir = dirname(fileURLToPath(import.meta.url));
  } else if (typeof __dirname !== 'undefined') {
    currentDir = __dirname;
  }
} catch (e) {
  // Fallback to process.cwd()
}

// Load .env from project root
dotenv.config({ path: resolve(currentDir, '../../.env') });   // backend/.env
dotenv.config({ path: resolve(currentDir, '../../../.env') }); // project root .env
dotenv.config(); // fallback: cwd/.env

// ── Validazione variabili obbligatorie ────────────────────────────────────────
const INSECURE_JWT_DEFAULTS = [
  'change-me-in-production',
  'change-me-in-production-very-long-secret-key',
];

const jwtSecret = process.env.JWT_SECRET;

if (!jwtSecret || jwtSecret.trim() === '') {
  console.error('[FATAL] JWT_SECRET non impostato. Genera un segreto sicuro con:\n  openssl rand -base64 64\ne impostalo nella variabile d\'ambiente JWT_SECRET.');
  process.exit(1);
}

if (INSECURE_JWT_DEFAULTS.includes(jwtSecret)) {
  console.error('[FATAL] JWT_SECRET usa un valore di default non sicuro. Imposta un segreto casuale di almeno 64 caratteri.');
  process.exit(1);
}

if (jwtSecret.length < 32) {
  console.error('[FATAL] JWT_SECRET troppo corto (minimo 32 caratteri). Genera un segreto sicuro con:\n  openssl rand -base64 64');
  process.exit(1);
}

// REDIS_PASSWORD obbligatorio in produzione (ma opzionale in on-premise su rete docker isolata)
if (process.env.NODE_ENV === 'production' && process.env.ON_PREMISE_MODE !== 'true') {
  const redisPassword = process.env.REDIS_PASSWORD;
  if (!redisPassword || redisPassword.trim() === '') {
    console.error('[FATAL] REDIS_PASSWORD non impostato. Genera una password sicura con:\n  openssl rand -base64 32');
    process.exit(1);
  }
}

// Cifratura a riposo (NIS2): se attiva, la KEK deve essere presente e valida (32 byte base64).
if (String(process.env.STORAGE_ENCRYPTION_ENABLED || '').toLowerCase() === 'true') {
  const raw = process.env.STORAGE_ENCRYPTION_KEY || '';
  const keyLen = raw ? Buffer.from(raw, 'base64').length : 0;
  if (keyLen !== 32) {
    console.error('[FATAL] STORAGE_ENCRYPTION_ENABLED=true ma STORAGE_ENCRYPTION_KEY mancante o non valida.\n  Serve una chiave a 256 bit in base64. Generala con:\n  openssl rand -base64 32\n  ⚠️ Conserva la chiave fuori banda: perderla significa perdere l\'accesso ai file cifrati.');
    process.exit(1);
  }
}
// ─────────────────────────────────────────────────────────────────────────────
