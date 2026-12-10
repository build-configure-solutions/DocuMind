import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { prisma } from '../config/database.js';

/**
 * Ambiti di lavoro salvati (redesign 4.0).
 * Le "facce" dell'ambito (dipartimento/progetto/fascicolo/tipologia/spazio aperto) salvate
 * come vista riutilizzabile nel navigatore. Ogni utente vede i propri + quelli condivisi.
 */
const router = Router();

const ALLOWED_TYPES = ['project', 'tipologia', 'custom'];

// GET /api/workspace-views — ambiti visibili all'utente (i propri + i condivisi)
router.get('/', authenticate, async (req, res, next) => {
  try {
    const views = await prisma.workspaceView.findMany({
      where: { OR: [{ ownerId: req.user.userId }, { shared: true }] },
      orderBy: [{ name: 'asc' }],
    });
    res.json(views);
  } catch (err) {
    // Tabella non ancora migrata (db push per-tenant non eseguito) → degrada a "nessun ambito salvato"
    if (err?.code === 'P2021') return res.json([]);
    next(err);
  }
});

// POST /api/workspace-views — salva l'ambito corrente (facce)
router.post('/', authenticate, async (req, res, next) => {
  try {
    const { name, type = 'custom', facets = {}, shared = false } = req.body;
    if (!name || !String(name).trim()) return res.status(400).json({ error: 'name è obbligatorio' });
    // Solo ADMIN/REVIEWER possono condividere un ambito con tutto il tenant
    const canShare = req.user.role === 'ADMIN' || req.user.role === 'REVIEWER';
    const view = await prisma.workspaceView.create({
      data: {
        name: String(name).trim().slice(0, 120),
        type: ALLOWED_TYPES.includes(type) ? type : 'custom',
        facets: (facets && typeof facets === 'object' && !Array.isArray(facets)) ? facets : {},
        ownerId: req.user.userId,
        shared: !!shared && canShare,
      },
    });
    res.status(201).json(view);
  } catch (err) {
    if (err?.code === 'P2021') return res.status(503).json({ error: 'Ambiti salvati non disponibili: migrazione del tenant non ancora eseguita (WorkspaceView).' });
    next(err);
  }
});

// DELETE /api/workspace-views/:id — elimina un ambito salvato (proprietario o ADMIN)
router.delete('/:id', authenticate, async (req, res, next) => {
  try {
    const view = await prisma.workspaceView.findUnique({ where: { id: req.params.id } });
    if (!view) return res.status(404).json({ error: 'Ambito non trovato' });
    if (view.ownerId !== req.user.userId && req.user.role !== 'ADMIN') {
      return res.status(403).json({ error: 'Permessi insufficienti' });
    }
    await prisma.workspaceView.delete({ where: { id: req.params.id } });
    res.json({ success: true });
  } catch (err) {
    if (err?.code === 'P2021') return res.status(503).json({ error: 'Ambiti salvati non disponibili: migrazione del tenant non ancora eseguita (WorkspaceView).' });
    next(err);
  }
});

export default router;
