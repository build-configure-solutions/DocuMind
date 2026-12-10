/**
 * Versione dell'applicazione mostrata da /api/health e dalle Impostazioni.
 *
 * Ordine: APP_VERSION (impostata dal vendor-tool con `git describe`, o a mano nel .env)
 * → `version` di backend/package.json (allineata al tag a ogni rilascio) → 'dev'.
 * Prima il fallback era fisso a '1.6.4': con lo stack docker-compose.2.0.yml, che non
 * imposta APP_VERSION, l'API dichiarava una versione sbagliata.
 */
import fs from 'fs';
import path from 'path';

function readPackageVersion(candidates) {
  for (const p of candidates) {
    try {
      const v = JSON.parse(fs.readFileSync(p, 'utf8')).version;
      if (v) return v;
    } catch { /* prova il successivo */ }
  }
  return null;
}

export function resolveAppVersion(env = process.env, candidates = [path.resolve(process.cwd(), 'package.json')]) {
  const fromEnv = (env.APP_VERSION || '').trim();
  if (fromEnv && fromEnv !== 'dev') return fromEnv;
  return readPackageVersion(candidates) || fromEnv || 'dev';
}

export const APP_VERSION = resolveAppVersion();
