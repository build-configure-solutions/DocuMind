import { Router } from 'express';
import { systemPrisma } from '../config/database.js';

const router = Router();

const STARTER_TENANT_SLUG = 'template_library';

/**
 * GET /api/tenant-directory — endpoint PUBBLICO (no auth, no tenant, no license).
 * Elenco minimale dei tenant attivi (slug + nome) per la landing di selezione:
 * il routing dell'app è path-based (/<slug>/login) e senza questo elenco un
 * operatore che apre l'host "nudo" non ha modo di scoprire l'URL corretto.
 * Esclude il donor template_library e i tenant archiviati/disattivati.
 * Disattivabile con TENANT_DIRECTORY_ENABLED=false (la landing mostra solo
 * il link al pannello SuperAdmin).
 */
router.get('/', async (req, res, next) => {
  try {
    if (String(process.env.TENANT_DIRECTORY_ENABLED ?? 'true').toLowerCase() === 'false') {
      return res.json({ enabled: false, tenants: [] });
    }
    const tenants = await systemPrisma.tenant.findMany({
      where: { isActive: true, slug: { not: STARTER_TENANT_SLUG } },
      select: { slug: true, nome: true },
      orderBy: { nome: 'asc' },
    });
    res.set('Cache-Control', 'public, max-age=30');
    res.json({ enabled: true, tenants });
  } catch (err) {
    next(err);
  }
});

export default router;
