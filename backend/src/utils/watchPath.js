/**
 * watchPath — risolve la cartella di un job batch "locale" nel percorso visto dal container.
 *
 * Il watcher gira in un container Linux: vede solo le cartelle montate (di default
 * `/app/watch`, montata da WATCH_FOLDER_20 / WATCH_FOLDER). Un percorso Windows come
 * `D:/Watch/...` per Linux è relativo: il watcher creava `/app/D:/Watch/...` vuota dentro il
 * container e osservava quella, senza errori. Qui:
 *   - un percorso Windows/UNC sotto WATCH_HOST_ROOT (la cartella host montata) viene tradotto
 *     nel percorso del container (`D:/Watch/a/b` → `/app/watch/a/b`);
 *   - qualsiasi altro percorso deve stare sotto una delle radici montate (WATCH_ROOTS,
 *     default `/app/watch`), altrimenti errore con spiegazione;
 *   - con `mustExist` la cartella deve esistere ed essere una directory.
 */
import fs from 'fs';
import path from 'path';

export class WatchPathError extends Error {
  constructor(message) { super(message); this.name = 'WatchPathError'; this.status = 400; }
}

export function getWatchRoots(env = process.env) {
  const raw = (env.WATCH_ROOTS || '').trim() || '/app/watch';
  return raw.split(',').map(s => s.trim()).filter(Boolean).map(r => path.posix.resolve(r));
}

const WIN_ABS_RE = /^[A-Za-z]:[\\/]/;
const isWindowsLike = (p) => WIN_ABS_RE.test(p) || p.startsWith('\\\\') || p.startsWith('//');
/** Normalizza separatori e barre finali per il confronto (case-insensitive su Windows). */
const normWin = (p) => p.replace(/\\/g, '/').replace(/\/+$/, '');

/**
 * @returns {string} percorso assoluto nel container
 * @throws {WatchPathError}
 */
export function resolveWatchFolder(input, { mustExist = true, env = process.env } = {}) {
  if (typeof input !== 'string' || !input.trim()) throw new WatchPathError('Indica la cartella da osservare.');
  let p = input.trim();

  // Fuori dal container (sviluppo nativo su Windows) o con WATCH_ROOTS=* non si vincola la radice.
  if (process.platform === 'win32' || (env.WATCH_ROOTS || '').trim() === '*') {
    const resolved = path.resolve(p);
    if (mustExist) checkDir(resolved);
    return resolved;
  }

  const roots = getWatchRoots(env);
  const primary = roots[0];

  if (isWindowsLike(p)) {
    const hostRoot = env.WATCH_HOST_ROOT ? normWin(env.WATCH_HOST_ROOT.trim()) : '';
    const np = normWin(p);
    if (hostRoot && isWindowsLike(hostRoot)
      && (np.toLowerCase() === hostRoot.toLowerCase() || np.toLowerCase().startsWith(hostRoot.toLowerCase() + '/'))) {
      p = path.posix.join(primary, np.slice(hostRoot.length));
    } else {
      const hint = hostRoot && isWindowsLike(hostRoot)
        ? `La cartella montata è ${hostRoot}: usa un percorso al suo interno, oppure ${primary}/...`
        : `Monta la cartella radice nel .env (es. WATCH_FOLDER_20=D:/Watch), ricrea i container e usa ${primary}/<sottocartelle>.`;
      throw new WatchPathError(`"${input}" è un percorso di Windows: il watcher gira in un container e vede solo ${primary}. ${hint}`);
    }
  }

  p = p.replace(/\\/g, '/');
  if (!p.startsWith('/')) {
    throw new WatchPathError(`"${input}" non è un percorso assoluto. Usa un percorso sotto ${primary}, es. ${primary}/fascicoli.`);
  }
  const resolved = path.posix.resolve(p);
  const inside = roots.some(r => resolved === r || resolved.startsWith(r.endsWith('/') ? r : r + '/'));
  if (!inside) {
    throw new WatchPathError(`"${resolved}" è fuori dalle cartelle montate nel container (${roots.join(', ')}).`);
  }

  if (mustExist) checkDir(resolved);
  return resolved;
}

function checkDir(resolved) {
  let st = null;
  try { st = fs.statSync(resolved); } catch { /* non esiste */ }
  if (!st) {
    throw new WatchPathError(`La cartella "${resolved}" non esiste nel container. Controlla il nome (maiuscole comprese) e che la radice sia montata con WATCH_FOLDER_20.`);
  }
  if (!st.isDirectory()) throw new WatchPathError(`"${resolved}" non è una cartella.`);
}

/** true se il percorso salvato in un job è utilizzabile dal watcher (assoluto e sotto una radice). */
export function isUsableWatchFolder(p, env = process.env) {
  try { resolveWatchFolder(p, { mustExist: false, env }); return true; } catch { return false; }
}
