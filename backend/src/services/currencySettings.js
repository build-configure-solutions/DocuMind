/**
 * Valuta dei costi mostrati.
 *
 * I listini dei fornitori (LLM_PRICING, Catalogo Modelli, OCR_PRICING) sono in dollari USA, e
 * così sono calcolati e salvati i CostRecord (`totalCost`). Le API dei costi convertono in euro
 * al cambio impostato dal SuperAdmin (SystemSettings "currency"), default USD_EUR_RATE o 0,86.
 * I dati salvati restano in USD: cambiare il tasso cambia solo la presentazione.
 */
import { systemPrisma } from '../config/database.js';

const SETTINGS_KEY = 'currency';
const CACHE_MS = 60_000;
const DEFAULT_RATE = 0.86;

let cache = null; // { rate, updatedAt, source, at }

function envRate() {
  const n = Number(process.env.USD_EUR_RATE);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_RATE;
}

export function isValidRate(n) {
  return Number.isFinite(n) && n > 0.01 && n < 100;
}

/** { rate, updatedAt, source: 'settings'|'default' } con cache di 60 s. */
export async function getCurrencySettings({ fresh = false } = {}) {
  if (!fresh && cache && Date.now() - cache.at < CACHE_MS) return cache;
  let rate = envRate();
  let updatedAt = null;
  let source = 'default';
  try {
    const row = await systemPrisma.systemSettings.findUnique({ where: { key: SETTINGS_KEY } });
    const v = Number(row?.value?.usdEurRate);
    if (isValidRate(v)) { rate = v; updatedAt = row.updatedAt; source = 'settings'; }
  } catch { /* DB non raggiungibile: tasso di default */ }
  cache = { rate, updatedAt, source, at: Date.now() };
  return cache;
}

export async function getUsdEurRate() {
  return (await getCurrencySettings()).rate;
}

export async function setUsdEurRate(rate) {
  const n = Number(rate);
  if (!isValidRate(n)) {
    const err = new Error('Tasso di cambio non valido (es. 0,86 = 1 USD vale 0,86 EUR).');
    err.status = 400;
    throw err;
  }
  await systemPrisma.systemSettings.upsert({
    where: { key: SETTINGS_KEY },
    create: { key: SETTINGS_KEY, value: { usdEurRate: n } },
    update: { value: { usdEurRate: n } },
  });
  cache = null;
  return getCurrencySettings({ fresh: true });
}

/** Informazione da allegare alle risposte: cosa significano gli importi. */
export function currencyInfo(rate) {
  return { code: 'EUR', source: 'USD', usdEurRate: rate };
}

/**
 * Converte in euro gli importi di una risposta dei costi: i numeri sotto chiavi che contengono
 * "cost" (totalCost, cost, costPerDocument…) o "platformTotal", e i valori numerici diretti delle
 * mappe "byXxx" / "dailyCosts". Token, conteggi e date restano invariati.
 */
const COST_KEY = /cost/i;
const MAP_KEY = /^by[A-Z]|cost/i;
const EXTRA_KEYS = new Set(['platformTotal']);

export function convertCosts(node, rate, { parentKey = '' } = {}) {
  if (Array.isArray(node)) return node.map((v) => convertCosts(v, rate, { parentKey }));
  if (!node || typeof node !== 'object' || node instanceof Date) return node;
  const out = {};
  for (const [k, v] of Object.entries(node)) {
    if (typeof v === 'number') {
      const isCost = COST_KEY.test(k) || EXTRA_KEYS.has(k) || MAP_KEY.test(parentKey);
      out[k] = isCost ? v * rate : v;
    } else if (v && typeof v === 'object' && !(v instanceof Date)) {
      out[k] = convertCosts(v, rate, { parentKey: k });
    } else {
      out[k] = v;
    }
  }
  return out;
}
