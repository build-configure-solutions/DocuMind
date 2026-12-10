import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.use(authenticate);

/**
 * GET /api/analytics/extracted-fields
 * Raggruppa i valori di un campo specifico (per template) e restituisce un'aggregazione numerica.
 * Accetta: templateId, field (path), operation (SUM, AVG, COUNT).
 */
router.get('/extracted-fields', async (req, res, next) => {
  try {
    const { templateId, field, operation = 'SUM', dateFrom, dateTo } = req.query;

    if (!templateId || !field) {
      return res.status(400).json({ error: 'templateId e field sono obbligatori' });
    }

    // Costruiamo la raw query.
    // 'field' è input utente → passato SEMPRE come parametro a jsonb_extract_path_text
    // (mai interpolato nella stringa SQL) per evitare SQL injection.

    let dateFilter = '';
    const params = [templateId];
    if (dateFrom) {
      params.push(new Date(dateFrom));
      dateFilter += ` AND "createdAt" >= $${params.length}`;
    }
    if (dateTo) {
      params.push(new Date(dateTo));
      dateFilter += ` AND "createdAt" <= $${params.length}`;
    }

    // op può valere solo 'SUM' o 'AVG' all'interno del branch (controllato per uguaglianza),
    // quindi la sua interpolazione è sicura. 'field' invece è bound come parametro.
    const op = String(operation).toUpperCase();
    let aggFunc = 'COUNT(1)';
    if (op === 'SUM' || op === 'AVG') {
      params.push(String(field));
      const fieldIdx = params.length;
      aggFunc = `${op}(CAST(NULLIF(jsonb_extract_path_text("extractedFields", $${fieldIdx}), '') AS numeric))`;
    }

    // Il $queryRaw via query engine Prisma NON eredita il search_path del tenant (con
    // PgBouncer la tabella non qualificata non si trova) → qualifichiamo con lo schema
    // del tenant, preso dal context (validato come allowlist).
    const schema = req.readPool?.dbSchema || req.pool?.dbSchema;
    if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) {
      return res.status(500).json({ error: 'Schema tenant non disponibile per la query analitica' });
    }

    const query = `
      SELECT ${aggFunc} as result
      FROM "${schema}"."Document"
      WHERE "templateId" = $1
      AND "deletedAt" IS NULL
      AND "status" = 'COMPLETED'
      ${dateFilter}
    `;

    // Fase 5: report analitico read-only → read-replica (tollera il lag).
    const result = await req.readPrisma.$queryRawUnsafe(query, ...params);

    res.json({
      templateId,
      field,
      operation: operation.toUpperCase(),
      result: result[0]?.result || 0
    });
  } catch (err) {
    next(err);
  }
});

export default router;
