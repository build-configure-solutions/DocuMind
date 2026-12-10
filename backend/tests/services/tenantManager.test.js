import { jest, describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';

// Mock ESM-corretto (jest.unstable_mockModule) di systemPrisma.
const mockFindUnique = jest.fn();
const mockExecuteRawUnsafe = jest.fn().mockResolvedValue([]);

jest.unstable_mockModule('../../src/config/database.js', () => ({
  systemPrisma: {
    tenant: { findUnique: (...a) => mockFindUnique(...a) },
    $executeRawUnsafe: (...a) => mockExecuteRawUnsafe(...a),
  },
}));

// createTenantSchema lancia `npx prisma db push` via child_process.exec:
// lo mockiamo così il test non dipende da un DB/CLI reale.
jest.unstable_mockModule('child_process', () => ({
  exec: (cmd, opts, cb) => {
    const done = typeof opts === 'function' ? opts : cb;
    done(null, { stdout: '', stderr: '' });
  },
}));

let tenantManager;
beforeAll(async () => {
  ({ tenantManager } = await import('../../src/services/tenantManager.js'));
});

beforeEach(() => {
  jest.clearAllMocks();
  mockExecuteRawUnsafe.mockResolvedValue([]);
  tenantManager.tenantClients.clear();
  tenantManager.tenantPools.clear();
});

afterAll(async () => {
  // Chiude eventuali client/pool creati per evitare handle aperti.
  for (const [, client] of tenantManager.tenantClients) { await client.$disconnect?.().catch(() => {}); }
  for (const [, pool] of tenantManager.tenantPools) { await pool.end?.().catch(() => {}); }
});

describe('TenantManager', () => {
  it('should throw if tenant does not exist', async () => {
    mockFindUnique.mockResolvedValueOnce(null);
    await expect(tenantManager.getTenantClient('invalid-slug')).rejects.toThrow(/not found or inactive/);
  });

  it('should create and cache tenant client if tenant exists', async () => {
    mockFindUnique.mockResolvedValue({ slug: 'valid-tenant', dbSchema: 'tenant_valid', isActive: true });
    process.env.DATABASE_URL = 'postgresql://user:pass@localhost:5432/db';

    const { prisma, pool } = await tenantManager.getTenantClient('valid-tenant');
    expect(prisma).toBeDefined();
    expect(pool).toBeDefined();

    // È in cache: una seconda chiamata non interroga di nuovo il DB
    const cached = await tenantManager.getTenantClient('valid-tenant');
    expect(cached.prisma).toBe(prisma);
    expect(mockFindUnique).toHaveBeenCalledTimes(1);
  });

  it('should create a schema safely', async () => {
    await tenantManager.createTenantSchema('new-tenant', 'tenant_new');
    expect(mockExecuteRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('CREATE SCHEMA IF NOT EXISTS "tenant_new";')
    );
  });
});
