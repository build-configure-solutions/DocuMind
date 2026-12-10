import { describe, it, expect } from '@jest/globals';
import { tokenTenantMismatch } from '../../src/middleware/auth.js';

// tokenTenantMismatch è una funzione pura: nessun mock necessario.
// L'env minima (DATABASE_URL/JWT_SECRET) è fornita da tests/setupEnv.js,
// così l'import di auth.js (→ config/database.js) non crasha senza un DB reale.
describe('tokenTenantMismatch — tenant binding del JWT', () => {
  it('consente un token usato sul proprio tenant', () => {
    expect(tokenTenantMismatch({ tenantSlug: 'acme' }, 'acme')).toBeNull();
  });

  it('nega con 403 un token usato su un altro tenant (bypass cross-tenant)', () => {
    expect(tokenTenantMismatch({ tenantSlug: 'acme' }, 'victim')).toMatchObject({ status: 403 });
  });

  it('forza il re-login (401) per token legacy privi di tenantSlug', () => {
    expect(tokenTenantMismatch({ userId: 'u1', role: 'ADMIN' }, 'acme')).toMatchObject({ status: 401 });
  });

  it('bypassa il controllo per il login SuperAdmin (reqTenantSlug = "system")', () => {
    expect(tokenTenantMismatch({ tenantSlug: null }, 'system')).toBeNull();
  });

  it('bypassa il controllo per le route /api/superadmin (reqTenantSlug undefined)', () => {
    expect(tokenTenantMismatch({ tenantSlug: null }, undefined)).toBeNull();
  });
});
