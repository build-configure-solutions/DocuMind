/**
 * Simulazione costi OCR/LLM (pagina Costi → scheda "Simulazione").
 *
 * Dato un numero di documenti da elaborare con OCR e con LLM, stima il costo con lo stesso
 * listino usato per i costi reali (LLM_PRICING + Catalogo Modelli del SuperAdmin, OCR_PRICING).
 * I consumi per documento (pagine, token per fase) partono dallo storico dell'ente
 * (getSimulationBaseline) e sono modificabili; senza storico si usano valori tipici.
 */
import { readPrisma, readPool } from '../config/database.js';
import { LLM_PRICING, OCR_PRICING } from '../utils/constants.js';
import { listCatalogPricing } from '../utils/pricingRegistry.js';

/** Fasi LLM della pipeline (operation = CostRecord.operation) con consumi tipici per documento. */
export const LLM_PHASES = [
  { operation: 'classification', label: 'Classificazione', inputTokens: 3000, outputTokens: 150, share: 1 },
  { operation: 'extraction', label: 'Estrazione campi', inputTokens: 4500, outputTokens: 900, share: 1 },
  { operation: 'validation', label: 'Validazione AI', inputTokens: 2500, outputTokens: 500, share: 1 },
  { operation: 'template_generation', label: 'Generazione template', inputTokens: 4000, outputTokens: 1500, share: 0.05 },
  { operation: 'text_extraction', label: 'Lettura testo con LLM (vision)', inputTokens: 6000, outputTokens: 2000, share: 0 },
];

/** Motori OCR simulabili: costo per pagina dal listino OCR. */
export const OCR_ENGINES = {
  tesseract: { label: 'Tesseract (locale)', perPage: OCR_PRICING.tesseract.perPage },
  azure_di_read: { label: 'Azure DI — lettura (read/layout)', perPage: OCR_PRICING.azure_di.read },
  azure_di_prebuilt: { label: 'Azure DI — modelli prebuilt (fatture, ricevute…)', perPage: OCR_PRICING.azure_di.prebuilt },
};

const DEFAULT_PAGES_PER_DOC = 3;
const MAX_DOCUMENTS = 100_000_000;

export class SimulationError extends Error {
  constructor(message) { super(message); this.name = 'SimulationError'; this.status = 400; }
}

/** Listino LLM completo: statico + Catalogo Modelli (stessa precedenza di calculateCost). */
export function priceTable() {
  return { ...listCatalogPricing(), ...LLM_PRICING };
}

function num(v, name, { min = 0, max = Infinity, integer = false } = {}) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n < min || n > max) throw new SimulationError(`Valore non valido per "${name}".`);
  return integer ? Math.round(n) : n;
}

/**
 * @param {object} input
 *   ocr: { documents, pagesPerDocument, engine }
 *   llm: { documents, model, phases: [{ operation, label?, inputTokens, outputTokens, share }] }
 * @param {object} [prices] listino LLM { model → { input, output, provider } } (per 1M token, USD)
 * @param {object} [opts] { rate }: cambio USD→valuta mostrata (1 = USD)
 */
export function simulateCosts(input = {}, prices = priceTable(), { rate = 1 } = {}) {
  const ocrIn = input.ocr || {};
  const llmIn = input.llm || {};

  // ── OCR ──
  const engineKey = ocrIn.engine || 'tesseract';
  const engine = OCR_ENGINES[engineKey];
  if (!engine) throw new SimulationError(`Motore OCR sconosciuto: "${engineKey}".`);
  const ocrDocs = num(ocrIn.documents, 'documenti OCR', { max: MAX_DOCUMENTS, integer: true });
  const pagesPerDoc = num(ocrIn.pagesPerDocument ?? DEFAULT_PAGES_PER_DOC, 'pagine per documento', { max: 10_000 });
  const pages = ocrDocs * pagesPerDoc;
  const perPage = engine.perPage * rate;
  const ocrCost = pages * perPage;

  // ── LLM ──
  const llmDocs = num(llmIn.documents, 'documenti LLM', { max: MAX_DOCUMENTS, integer: true });
  const model = llmIn.model || null;
  const listPrice = model ? prices[model] : null;
  const price = listPrice ? { input: listPrice.input * rate, output: listPrice.output * rate, provider: listPrice.provider } : null;
  if (llmDocs > 0 && !price) throw new SimulationError(model ? `Modello senza prezzo nel listino: "${model}".` : 'Scegli il modello LLM.');
  const phasesIn = Array.isArray(llmIn.phases) ? llmIn.phases : LLM_PHASES;

  const phases = phasesIn.map((p) => {
    const share = num(p.share, `incidenza ${p.operation}`, { max: 10 });
    const inTok = num(p.inputTokens, `token input ${p.operation}`, { max: 2_000_000 });
    const outTok = num(p.outputTokens, `token output ${p.operation}`, { max: 2_000_000 });
    const runs = llmDocs * share;
    const inputTokens = runs * inTok;
    const outputTokens = runs * outTok;
    const cost = price ? (inputTokens / 1e6) * price.input + (outputTokens / 1e6) * price.output : 0;
    return { operation: p.operation, label: p.label || p.operation, share, runs, inputTokens, outputTokens, cost };
  });
  const llmCost = phases.reduce((s, p) => s + p.cost, 0);
  const llmIn_ = phases.reduce((s, p) => s + p.inputTokens, 0);
  const llmOut = phases.reduce((s, p) => s + p.outputTokens, 0);

  const total = ocrCost + llmCost;
  const documents = Math.max(ocrDocs, llmDocs);
  return {
    ocr: { documents: ocrDocs, pagesPerDocument: pagesPerDoc, pages, engine: engineKey, engineLabel: engine.label, perPage, cost: ocrCost },
    llm: {
      documents: llmDocs, model, price: price ? { input: price.input, output: price.output, provider: price.provider } : null,
      inputTokens: llmIn_, outputTokens: llmOut, phases, cost: llmCost,
      costPerDocument: llmDocs > 0 ? llmCost / llmDocs : 0,
    },
    total,
    costPerDocument: documents > 0 ? total / documents : 0,
  };
}

/**
 * Aggregati grezzi dello storico costi di UNO schema tenant (ultimi `days` giorni):
 * per operazione documenti distinti e somme dei token, documenti totali, modelli LLM usati,
 * motori OCR usati. Sommabili tra enti (i documenti di enti diversi sono distinti).
 */
export async function queryBaselineAggregates(client, schema, days = 90) {
  if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) {
    throw new Error(`queryBaselineAggregates: schema tenant assente o non valido ("${schema}")`);
  }
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const T = `"${schema}"."CostRecord"`;
  const [opRows, totRows, modelRows, engineRows] = await Promise.all([
    client.$queryRawUnsafe(
      `SELECT operation, COUNT(DISTINCT "documentId")::int AS docs,
              COALESCE(SUM("inputTokens"), 0)::float AS inp, COALESCE(SUM("outputTokens"), 0)::float AS outp
       FROM ${T} WHERE "createdAt" >= $1 AND "documentId" IS NOT NULL
       GROUP BY operation`,
      since,
    ),
    client.$queryRawUnsafe(
      `SELECT COUNT(DISTINCT "documentId")::int AS docs FROM ${T} WHERE "createdAt" >= $1 AND "documentId" IS NOT NULL`,
      since,
    ),
    client.$queryRawUnsafe(
      `SELECT model, COUNT(*)::int AS n FROM ${T}
       WHERE "createdAt" >= $1 AND operation <> 'ocr' GROUP BY model`,
      since,
    ),
    client.$queryRawUnsafe(
      `SELECT provider, COUNT(DISTINCT "documentId")::int AS docs FROM ${T}
       WHERE "createdAt" >= $1 AND operation = 'ocr' GROUP BY provider`,
      since,
    ),
  ]);
  const agg = emptyAggregates();
  agg.documents = Number(totRows?.[0]?.docs || 0);
  for (const r of opRows) agg.ops[r.operation] = { docs: Number(r.docs), inp: Number(r.inp), outp: Number(r.outp) };
  for (const r of modelRows) agg.models[r.model] = Number(r.n);
  for (const r of engineRows) agg.engines[r.provider] = Number(r.docs);
  return agg;
}

export function emptyAggregates() {
  return { documents: 0, ops: {}, models: {}, engines: {} };
}

/** Somma gli aggregati di più enti. */
export function mergeAggregates(list) {
  const out = emptyAggregates();
  for (const a of list) {
    out.documents += a.documents;
    for (const [op, v] of Object.entries(a.ops)) {
      const o = (out.ops[op] ||= { docs: 0, inp: 0, outp: 0 });
      o.docs += v.docs; o.inp += v.inp; o.outp += v.outp;
    }
    for (const [m, n] of Object.entries(a.models)) out.models[m] = (out.models[m] || 0) + n;
    for (const [e, n] of Object.entries(a.engines)) out.engines[e] = (out.engines[e] || 0) + n;
  }
  return out;
}

/**
 * Consumi medi per documento dagli aggregati:
 * - per ogni fase LLM: incidenza (documenti con quella fase / documenti elaborati) e token medi
 *   per documento (somma su tutte le esecuzioni del documento, ritentativi inclusi);
 * - OCR: incidenza, pagine medie per documento (il costManager registra le pagine in
 *   inputTokens), motore più usato;
 * - modello LLM più usato con un prezzo a listino.
 * Fasi senza storico (o aggregati vuoti = "valori tipici") → valori tipici (source: 'default').
 */
export function buildBaseline(agg = emptyAggregates(), { days = 90 } = {}) {
  const documents = agg.documents;
  const phases = LLM_PHASES.map((p) => {
    const r = agg.ops[p.operation];
    if (!r || !documents || !r.docs) return { ...p, documents: 0, source: 'default' };
    return {
      ...p,
      inputTokens: Math.round(r.inp / r.docs),
      outputTokens: Math.round(r.outp / r.docs),
      share: Math.round((r.docs / documents) * 1000) / 1000,
      documents: r.docs,
      source: 'history',
    };
  });

  const ocr = agg.ops.ocr;
  const ocrDocs = ocr?.docs || 0;
  const topEngine = Object.entries(agg.engines).sort((a, b) => b[1] - a[1])[0]?.[0];
  const prices = priceTable();
  const usedModels = Object.entries(agg.models).sort((a, b) => b[1] - a[1])
    .map(([model, records]) => ({ model, records, priced: !!prices[model] }));

  return {
    days,
    documents,
    ocr: {
      documents: ocrDocs,
      share: documents ? Math.round((ocrDocs / documents) * 1000) / 1000 : null,
      pagesPerDocument: ocrDocs ? Math.round((ocr.inp / ocrDocs) * 10) / 10 : DEFAULT_PAGES_PER_DOC,
      engine: topEngine === 'azure_di' ? 'azure_di_read' : 'tesseract',
      source: ocrDocs ? 'history' : 'default',
    },
    phases,
    suggestedModel: usedModels.find((m) => m.priced)?.model || null,
    usedModels: usedModels.slice(0, 5),
  };
}

/** Storico dell'ente corrente (contesto tenant, read-replica come il cost summary). */
export async function getSimulationBaseline(days = 90) {
  const agg = await queryBaselineAggregates(readPrisma, readPool.dbSchema, days);
  return buildBaseline(agg, { days });
}

/** Listino (LLM per 1M token, OCR per pagina) convertito alla valuta mostrata. */
export function pricingInCurrency(rate = 1) {
  const llm = Object.fromEntries(Object.entries(priceTable()).map(([m, p]) => [m, { ...p, input: p.input * rate, output: p.output * rate }]));
  const ocr = {
    tesseract: { ...OCR_PRICING.tesseract, perPage: OCR_PRICING.tesseract.perPage * rate },
    azure_di: { ...OCR_PRICING.azure_di, read: OCR_PRICING.azure_di.read * rate, prebuilt: OCR_PRICING.azure_di.prebuilt * rate },
  };
  return { llm, ocr };
}

/** Motori OCR simulabili con il costo per pagina nella valuta mostrata. */
export function ocrEnginesInCurrency(rate = 1) {
  return Object.fromEntries(Object.entries(OCR_ENGINES).map(([k, e]) => [k, { ...e, perPage: e.perPage * rate }]));
}
