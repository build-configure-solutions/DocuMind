import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { v4 as uuidv4 } from 'uuid';

/**
 * SCALE-5a (v1.2) — eviction LRU dei client tenant in TenantManager.
 * Le cache (tenantClients/tenantPools) crescevano illimitate. Ora, al superamento di
 * MAX_TENANT_CLIENTS, si evict il client meno-recentemente-usato MA solo se inattivo da
 * almeno TENANT_CLIENT_MIN_IDLE_MS (così non si tocca un client "caldo" con query in volo).
 *
 * NB: i client/pool sono lazy (nessuna connessione finché non si interroga), quindi il
 * test esercita la sola logica di cache senza provisioning fisico degli schemi.
 */
describe('SCALE-5a — eviction LRU dei client tenant', () => {
  const rand = uuidv4().substring(0, 8);
  const slugs = ['a', 'b', 'c'].map((s) => `test_lru_${s}_${rand}`);
  const createdIds = [];

  const clearCache = async () => {
    for (const slug of [...tenantManager.tenantClients.keys()]) {
      await tenantManager._evictTenantClient(slug);
    }
  };

  beforeAll(async () => {
    await clearCache(); // baseline pulito (il TenantManager è un singleton condiviso)
    for (const slug of slugs) {
      const t = await systemPrisma.tenant.create({
        data: { slug, nome: slug, dbSchema: `tenant_${slug}`, isActive: true },
      });
      createdIds.push(t.id);
    }
  }, 60000);

  afterAll(async () => {
    await clearCache();
    for (const id of createdIds) await systemPrisma.tenant.delete({ where: { id } }).catch(() => {});
    delete process.env.MAX_TENANT_CLIENTS;
    delete process.env.TENANT_CLIENT_MIN_IDLE_MS;
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('evict il client LRU al superamento di MAX_TENANT_CLIENTS, mantenendo i caldi', async () => {
    await clearCache();
    process.env.MAX_TENANT_CLIENTS = '2';
    process.env.TENANT_CLIENT_MIN_IDLE_MS = '0'; // qualunque LRU è evictabile subito
    const [A, B, C] = slugs;

    await tenantManager.getTenantClient(A); // {A}
    await tenantManager.getTenantClient(B); // {A,B}
    await tenantManager.getTenantClient(A); // hit: A rinfrescato → B diventa il LRU
    await tenantManager.getTenantClient(C); // size 2 ≥ 2 → evict LRU=B → {A,C}

    expect(tenantManager.tenantClients.size).toBe(2);
    expect(tenantManager.tenantClients.has(A)).toBe(true);
    expect(tenantManager.tenantClients.has(C)).toBe(true);
    expect(tenantManager.tenantClients.has(B)).toBe(false); // evicted (LRU)
    expect(tenantManager.tenantPools.has(B)).toBe(false);   // pool dismesso → niente leak
    expect(tenantManager.tenantLastAccess.has(B)).toBe(false);
  });

  it('NON evict se tutti i client sono "caldi" (guardia TENANT_CLIENT_MIN_IDLE_MS)', async () => {
    await clearCache();
    process.env.MAX_TENANT_CLIENTS = '2';
    process.env.TENANT_CLIENT_MIN_IDLE_MS = '999999'; // nessuno inattivo da così tanto
    const [A, B, C] = slugs;

    await tenantManager.getTenantClient(A);
    await tenantManager.getTenantClient(B);
    await tenantManager.getTenantClient(C); // tutti appena usati → nessuna eviction

    // La cache supera temporaneamente il cap: corretto, in quel momento servono tutti.
    expect(tenantManager.tenantClients.size).toBe(3);
    expect(tenantManager.tenantClients.has(A)).toBe(true);
    expect(tenantManager.tenantClients.has(B)).toBe(true);
    expect(tenantManager.tenantClients.has(C)).toBe(true);
  });
});
