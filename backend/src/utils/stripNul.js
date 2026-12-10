/**
 * stripNul — rimuove il carattere NUL (U+0000) dai valori destinati a Postgres.
 *
 * Postgres non accetta 0x00 né nelle colonne text ("invalid byte sequence for encoding
 * UTF8: 0x00", codice 22021) né nelle stringhe dentro jsonb ("unsupported Unicode escape
 * sequence", 22P05). Alcuni PDF (export da gestionali, font con mappature anomale) lo
 * producono nel testo estratto o nei metadati: senza pulizia l'upload fallisce con 500.
 *
 * Ricorre solo su stringhe, array e oggetti "semplici": Date, Buffer, Decimal e simili
 * restano invariati. Restituisce lo stesso riferimento se non c'è nulla da pulire.
 */
const NUL_RE = /\u0000/g;
const MAX_DEPTH = 12;

function isPlainObject(v) {
  if (v === null || typeof v !== 'object') return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export function stripNul(value, depth = 0) {
  if (typeof value === 'string') {
    return value.includes('\u0000') ? value.replace(NUL_RE, '') : value;
  }
  if (depth > MAX_DEPTH) return value;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v) => {
      const c = stripNul(v, depth + 1);
      if (c !== v) changed = true;
      return c;
    });
    return changed ? out : value;
  }
  if (isPlainObject(value)) {
    let out = null;
    for (const key of Object.keys(value)) {
      const v = value[key];
      const c = stripNul(v, depth + 1);
      if (c !== v) {
        if (!out) out = { ...value };
        out[key] = c;
      }
    }
    return out || value;
  }
  return value;
}

/** Applica stripNul ai dati di scrittura di un'operazione Prisma (create/update/upsert/createMany). */
export function stripNulArgs(operation, args) {
  if (!args) return args;
  if (operation === 'upsert') {
    const create = stripNul(args.create);
    const update = stripNul(args.update);
    return create === args.create && update === args.update ? args : { ...args, create, update };
  }
  if (!('data' in args)) return args;
  const data = stripNul(args.data);
  return data === args.data ? args : { ...args, data };
}
