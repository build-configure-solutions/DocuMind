/**
 * Batch nello stack a più container: il watcher riallinea i job con il DB (reconcile).
 * Simula ciò che fa il container `watcher` quando l'API crea, modifica, mette in pausa o
 * elimina un job (avviso via Redis + riallineamento periodico).
 * Integration (Postgres + tenant dinamico).
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { v4 as uuidv4 } from 'uuid';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { folderWatcher } from '../../src/services/folderWatcher.js';
import { dropSchema } from '../helpers/dropSchema.js';

describe('FolderWatcher.reconcile — job batch gestiti dal watcher', () => {
  let tenantSlug, tPrisma, user, root, prevRoots;

  beforeAll(async () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'batch-reconcile-'));
    fs.mkdirSync(path.join(root, 'in'), { recursive: true });
    prevRoots = process.env.WATCH_ROOTS;
    process.env.WATCH_ROOTS = root;

    const rand = uuidv4().substring(0, 8);
    tenantSlug = `test_batchrec_${rand}`;
    await systemPrisma.tenant.create({ data: { nome: `Batch ${rand}`, slug: tenantSlug, dbSchema: tenantSlug, isActive: true } });
    await tenantManager.createTenantSchema(tenantSlug, tenantSlug);
    tPrisma = (await tenantManager.getTenantClient(tenantSlug)).prisma;
    user = await tPrisma.user.create({ data: { username: `u_${rand}`, displayName: 'U', role: 'ADMIN' } });
  }, 30000);

  afterAll(async () => {
    await folderWatcher.stopAll();
    if (prevRoots === undefined) delete process.env.WATCH_ROOTS; else process.env.WATCH_ROOTS = prevRoots;
    if (tPrisma) {
      await dropSchema(tPrisma, tenantSlug);
      await tPrisma.$disconnect();
    }
    await systemPrisma.tenant.deleteMany({ where: { slug: tenantSlug } });
    await systemPrisma.$disconnect();
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('avvia i job ACTIVE, riavvia quelli modificati, ferma quelli in pausa o eliminati', async () => {
    const job = await tPrisma.batchJob.create({
      data: { name: 'rec', watchFolder: path.join(root, 'in'), sourceType: 'local', status: 'ACTIVE', createdById: user.id },
    });

    await folderWatcher.reconcile();
    expect(folderWatcher.isWatching(job.id)).toBe(true);

    // Nessun cambiamento → nessun riavvio
    const fp = folderWatcher.jobFingerprints.get(job.id);
    expect((await folderWatcher.reconcile()).restarted).toBe(0);

    // Configurazione cambiata (es. cartella di output) → riavvio con la nuova impronta
    await tPrisma.batchJob.update({ where: { id: job.id }, data: { outputFolder: path.join(root, 'out') } });
    expect((await folderWatcher.reconcile()).restarted).toBe(1);
    expect(folderWatcher.isWatching(job.id)).toBe(true);
    expect(folderWatcher.jobFingerprints.get(job.id)).not.toBe(fp);

    // Contatori aggiornati dalla pipeline (updatedAt cambia) → NON riavvia
    await tPrisma.batchJob.update({ where: { id: job.id }, data: { processedFiles: { increment: 1 } } });
    expect((await folderWatcher.reconcile()).restarted).toBe(0);

    // Tutti i file elaborati (COMPLETED) → la cartella resta osservata
    await tPrisma.batchJob.update({ where: { id: job.id }, data: { status: 'COMPLETED' } });
    expect((await folderWatcher.reconcile()).stopped).toBe(0);
    expect(folderWatcher.isWatching(job.id)).toBe(true);

    // Pausa → fermato
    await tPrisma.batchJob.update({ where: { id: job.id }, data: { status: 'PAUSED' } });
    expect((await folderWatcher.reconcile()).stopped).toBe(1);
    expect(folderWatcher.isWatching(job.id)).toBe(false);

    // Ripresa → riavviato; eliminazione → fermato
    await tPrisma.batchJob.update({ where: { id: job.id }, data: { status: 'ACTIVE' } });
    await folderWatcher.reconcile();
    expect(folderWatcher.isWatching(job.id)).toBe(true);
    await tPrisma.batchJob.delete({ where: { id: job.id } });
    await folderWatcher.reconcile();
    expect(folderWatcher.isWatching(job.id)).toBe(false);
  }, 30000);

  it('un job con cartella non valida non parte e non viene ritentato finché non cambia', async () => {
    const bad = await tPrisma.batchJob.create({
      data: { name: 'bad', watchFolder: 'D:/Watch/non-montata', sourceType: 'local', status: 'ACTIVE', createdById: user.id },
    });
    const first = await folderWatcher.reconcile();
    expect(folderWatcher.isWatching(bad.id)).toBe(false);
    expect(first.started).toBe(0);
    expect(folderWatcher.failedStarts.has(bad.id)).toBe(true);
    // la cartella "prenotata" viene liberata
    expect([...folderWatcher.watchedFolders.values()]).not.toContain(bad.id);
    // non crea la cartella relativa nel processo
    expect(fs.existsSync(path.resolve('D:/Watch/non-montata'))).toBe(false);

    await tPrisma.batchJob.delete({ where: { id: bad.id } });
    await folderWatcher.reconcile();
    expect(folderWatcher.failedStarts.has(bad.id)).toBe(false);
  }, 30000);
});
