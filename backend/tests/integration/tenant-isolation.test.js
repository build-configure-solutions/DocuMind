import { systemPrisma } from '../../src/config/database.js';
import { tenantManager } from '../../src/services/tenantManager.js';
import { v4 as uuidv4 } from 'uuid';
import { dropSchema } from '../helpers/dropSchema.js';

// Override timeout as schema push can take a few seconds

describe('Tenant Isolation Integration Test', () => {
  let tenantA, tenantB;
  let clientA, clientB;

  beforeAll(async () => {
    // 1. Create two random tenants to avoid collision with existing data
    const idA = uuidv4().substring(0, 8);
    const idB = uuidv4().substring(0, 8);
    
    tenantA = await systemPrisma.tenant.create({
      data: {
        slug: `test-tenant-a-${idA}`,
        nome: 'Test Tenant A',
        dbSchema: `tenant_test_a_${idA}`
      }
    });

    tenantB = await systemPrisma.tenant.create({
      data: {
        slug: `test-tenant-b-${idB}`,
        nome: 'Test Tenant B',
        dbSchema: `tenant_test_b_${idB}`
      }
    });

    // 2. Generate schemas in Postgres
    await tenantManager.createTenantSchema(tenantA.slug, tenantA.dbSchema);
    await tenantManager.createTenantSchema(tenantB.slug, tenantB.dbSchema);

    // 3. Obtain tenant-specific Prisma clients
    const resA = await tenantManager.getTenantClient(tenantA.slug);
    clientA = resA.prisma;
    
    const resB = await tenantManager.getTenantClient(tenantB.slug);
    clientB = resB.prisma;
  }, 120000);

  afterAll(async () => {
    // Cleanup: Drop schemas physically
    if (tenantA) {
      await dropSchema(systemPrisma, tenantA.dbSchema);
      await systemPrisma.tenant.delete({ where: { id: tenantA.id } });
    }
    if (tenantB) {
      await dropSchema(systemPrisma, tenantB.dbSchema);
      await systemPrisma.tenant.delete({ where: { id: tenantB.id } });
    }
    
    // Close connections to prevent Jest open handles
    if (clientA) await clientA.$disconnect();
    if (clientB) await clientB.$disconnect();
    await systemPrisma.$disconnect();
  });

  it('should not leak data between isolated tenant schemas', async () => {
    // 4. Insert data exclusively into Tenant A
    const dipCodice = `DIP-${uuidv4()}`;
    await clientA.dipartimento.create({
      data: {
        codice: dipCodice,
        nome: 'Dipartimento Segreto A'
      }
    });

    // Verify it exists in Tenant A
    const verifyA = await clientA.dipartimento.findUnique({
      where: { codice: dipCodice }
    });
    expect(verifyA).not.toBeNull();
    expect(verifyA.nome).toBe('Dipartimento Segreto A');

    // 5. Query Tenant B for the exact same data - must be null!
    const verifyB = await clientB.dipartimento.findUnique({
      where: { codice: dipCodice }
    });
    
    // mathematical isolation proven!
    expect(verifyB).toBeNull();
  });
});
