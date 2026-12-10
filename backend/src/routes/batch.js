import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { prisma } from '../config/database.js';
import { requestStart, requestStop, requestRestart } from '../services/batchControl.js';
import { resolveWatchFolder, WatchPathError } from '../utils/watchPath.js';

const router = Router();

// GET /api/batch - List all batch jobs
router.get('/', authenticate, async (req, res, next) => {
  try {
    const jobs = await prisma.batchJob.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        createdBy: { select: { id: true, username: true, displayName: true } },
        _count: { select: { documents: { where: { deletedAt: null } } } },
      },
    });
    res.json(jobs);
  } catch (err) { next(err); }
});

// POST /api/batch - Create a new batch job
router.post('/', authenticate, async (req, res, next) => {
  try {
    const { name, sourceType, structure, dipartimentoId, progettoId, processingOpts } = req.body;
    let { watchFolder, outputFolder } = req.body;
    if (!watchFolder) return res.status(400).json({ error: 'watchFolder is required' });
    // Cartelle locali: percorso del container (traduce D:/... se è sotto la radice montata) e
    // cartella esistente, invece di osservare in silenzio una cartella vuota creata nel container.
    if ((sourceType || 'local') !== 'blob') {
      try {
        watchFolder = resolveWatchFolder(watchFolder);
        if (outputFolder) outputFolder = resolveWatchFolder(outputFolder, { mustExist: false });
      } catch (e) {
        if (e instanceof WatchPathError) return res.status(400).json({ error: e.message });
        throw e;
      }
    }
    if (structure === 'fascicoli' && !progettoId) {
      return res.status(400).json({ error: 'La modalità "cartella di fascicoli" richiede un progetto: ogni sottocartella diventa un fascicolo del progetto.' });
    }

    // In modalità "cartella di fascicoli" i tipi possono essere misti → forza il riconoscimento
    // automatico (niente template forzato), a prescindere da cosa arriva dal client.
    let finalOpts = processingOpts;
    if (structure === 'fascicoli' && processingOpts && typeof processingOpts === 'object') {
      const { forcedTemplateId, forcedCategory, ...rest } = processingOpts;
      finalOpts = { ...rest, extractionStrategy: 'AUTO' };
    }

    // Evita due job sulla stessa cartella: causava doppia lettura e documenti duplicati.
    const overlapping = await prisma.batchJob.findFirst({
      where: { watchFolder, status: { in: ['ACTIVE', 'PAUSED', 'COMPLETED'] } },
      select: { id: true, name: true },
    });
    if (overlapping) {
      return res.status(409).json({
        error: `Esiste già un job batch ("${overlapping.name || overlapping.id}") che osserva la cartella ${watchFolder}. Usa quello oppure scegli un'altra cartella.`,
      });
    }

    const job = await prisma.batchJob.create({
      data: {
        name: name || `Batch ${new Date().toLocaleDateString('it-IT')}`,
        watchFolder,
        outputFolder: outputFolder || null,
        sourceType: sourceType || 'local',
        structure: structure === 'fascicoli' ? 'fascicoli' : 'flat',
        dipartimentoId: dipartimentoId || null,
        progettoId: progettoId || null,
        processingOpts: finalOpts,
        createdById: req.user.userId,
      },
    });

    // Avvio immediato: nel processo watcher (monolite) direttamente, altrimenti avviso via Redis
    await requestStart(job, req.tenantSlug);

    const io = req.app.get('io');
    if (io) io.emit('batch-job-created', job);

    res.status(201).json(job);
  } catch (err) { next(err); }
});

// GET /api/batch/:id
router.get('/:id', authenticate, async (req, res, next) => {
  try {
    const job = await prisma.batchJob.findUnique({
      where: { id: req.params.id },
      include: {
        createdBy: { select: { id: true, username: true, displayName: true } },
        documents: {
          where: { deletedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: {
            id: true, originalName: true, status: true, finalCategory: true,
            createdAt: true, processingTime: true,
          },
        },
        _count: { select: { documents: { where: { deletedAt: null } } } },
      },
    });
    if (!job) return res.status(404).json({ error: 'Batch job not found' });
    res.json(job);
  } catch (err) { next(err); }
});

// PUT /api/batch/:id - Update (pause/resume/update settings)
router.put('/:id', authenticate, async (req, res, next) => {
  try {
    const { status, name, processingOpts, dipartimentoId, progettoId } = req.body;
    let { outputFolder } = req.body;
    if (outputFolder) {
      const current = await prisma.batchJob.findUnique({ where: { id: req.params.id }, select: { sourceType: true } });
      if (current && current.sourceType !== 'blob') {
        try { outputFolder = resolveWatchFolder(outputFolder, { mustExist: false }); } catch (e) {
          if (e instanceof WatchPathError) return res.status(400).json({ error: e.message });
          throw e;
        }
      }
    }
    const job = await prisma.batchJob.update({
      where: { id: req.params.id },
      data: {
        ...(status && { status }),
        ...(name && { name }),
        ...(outputFolder !== undefined && { outputFolder: outputFolder || null }),
        ...(processingOpts && { processingOpts }),
        ...(dipartimentoId !== undefined && { dipartimentoId }),
        ...(progettoId !== undefined && { progettoId }),
      },
    });

    // Pausa/ripresa; su un job attivo una modifica di configurazione lo riavvia per applicarla
    if (status === 'PAUSED') {
      await requestStop(job.id, req.tenantSlug);
    } else if (status === 'ACTIVE') {
      await requestStart(job, req.tenantSlug);
    } else if (job.status === 'ACTIVE' && (outputFolder !== undefined || processingOpts || dipartimentoId !== undefined || progettoId !== undefined)) {
      await requestRestart(job, req.tenantSlug);
    }

    const io = req.app.get('io');
    if (io) io.emit('batch-job-updated', job);

    res.json(job);
  } catch (err) { next(err); }
});

// DELETE /api/batch/:id
router.delete('/:id', authenticate, requireRole('ADMIN', 'REVIEWER'), async (req, res, next) => {
  try {
    // Ferma il watcher prima di eliminare
    await requestStop(req.params.id, req.tenantSlug);
    await prisma.batchJob.delete({ where: { id: req.params.id } });

    const io = req.app.get('io');
    if (io) io.emit('batch-job-deleted', { id: req.params.id });

    res.json({ message: 'Batch job eliminato' });
  } catch (err) { next(err); }
});

export default router;
