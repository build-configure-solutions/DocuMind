import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { CostManager } from '../services/costManager.js';
import { prisma } from '../config/database.js';
import { simulateCosts, getSimulationBaseline, LLM_PHASES, pricingInCurrency, ocrEnginesInCurrency } from '../services/costSimulator.js';
import { getUsdEurRate, convertCosts, currencyInfo } from '../services/currencySettings.js';

const router = Router();
const costManager = new CostManager();

// GET /api/costs/summary
router.get('/summary', authenticate, async (req, res, next) => {
  try {
    const { period = '30d' } = req.query;
    const summary = await costManager.getCostSummary(period);

    // Sprint 1.2: arricchisci con nomi di progetto/dipartimento dal catalogo
    const progettoIds     = Object.keys(summary.byProgetto    || {});
    const dipartimentoIds = Object.keys(summary.byDipartimento || {});
    const areaIds         = Object.keys(summary.byArea         || {});

    const [progetti, dipartimenti, aree] = await Promise.all([
      progettoIds.length > 0
        ? prisma.progetto.findMany({
            where: { id: { in: progettoIds } },
            select: { id: true, nome: true, codice: true },
          })
        : [],
      dipartimentoIds.length > 0
        ? prisma.dipartimento.findMany({
            where: { id: { in: dipartimentoIds } },
            select: { id: true, nome: true, codice: true },
          })
        : [],
      areaIds.length > 0
        ? prisma.area.findMany({ where: { id: { in: areaIds } }, select: { id: true, nome: true } })
        : [],
    ]);

    const rate = await getUsdEurRate();
    res.json({ ...convertCosts({
      ...summary,
      // Array arricchiti con nome + costo — pronti per grafici (per ambito: dip/prog/area/tipologia)
      progettiBreakdown: progetti
        .map(p => ({ id: p.id, nome: p.nome, codice: p.codice, cost: summary.byProgetto[p.id] || 0 }))
        .sort((a, b) => b.cost - a.cost),
      dipartimentiBreakdown: dipartimenti
        .map(d => ({ id: d.id, nome: d.nome, codice: d.codice, cost: summary.byDipartimento[d.id] || 0 }))
        .sort((a, b) => b.cost - a.cost),
      areeBreakdown: aree
        .map(a => ({ id: a.id, nome: a.nome, cost: summary.byArea[a.id] || 0 }))
        .sort((a, b) => b.cost - a.cost),
      tipologieBreakdown: Object.entries(summary.byTipologia || {})
        .map(([nome, cost]) => ({ id: nome, nome, cost }))
        .sort((a, b) => b.cost - a.cost),
    }, rate), currency: currencyInfo(rate) });
  } catch (err) {
    next(err);
  }
});

// GET /api/costs/history
router.get('/history', authenticate, async (req, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const history = await costManager.getCostHistory(parseInt(page), parseInt(limit));
    const rate = await getUsdEurRate();
    res.json({ ...convertCosts(history, rate), currency: currencyInfo(rate) });
  } catch (err) {
    next(err);
  }
});

// GET /api/costs/pricing
router.get('/pricing', authenticate, async (req, res, next) => {
  try {
    // Listino statico + modelli del Catalogo (SuperAdmin), gli stessi prezzi dei costi reali,
    // convertiti da USD a EUR al cambio impostato dal SuperAdmin.
    const rate = await getUsdEurRate();
    res.json({ ...pricingInCurrency(rate), currency: currencyInfo(rate) });
  } catch (err) { next(err); }
});

// GET /api/costs/simulation/baseline?days=90 — consumi medi per documento dallo storico
router.get('/simulation/baseline', authenticate, async (req, res, next) => {
  try {
    const days = Math.min(Math.max(parseInt(req.query.days, 10) || 90, 1), 365);
    const baseline = await getSimulationBaseline(days);
    const rate = await getUsdEurRate();
    res.json({ ...baseline, ocrEngines: ocrEnginesInCurrency(rate), defaultPhases: LLM_PHASES, currency: currencyInfo(rate) });
  } catch (err) { next(err); }
});

// POST /api/costs/simulate — stima dei costi per N documenti (OCR + LLM)
router.post('/simulate', authenticate, async (req, res, next) => {
  try {
    const rate = await getUsdEurRate();
    res.json({ ...simulateCosts(req.body || {}, undefined, { rate }), currency: currencyInfo(rate) });
  } catch (err) {
    if (err.status === 400) return res.status(400).json({ error: err.message });
    next(err);
  }
});

export default router;
