import { prisma, systemPrisma } from './src/config/database.js';
import { tenantContext } from './src/context.js';

async function test() {
  console.log("Starting test...");
  
  const tenant = await systemPrisma.tenant.findFirst();
  if (!tenant) {
    console.log("No tenants");
    process.exit(0);
  }
  
  const { tenantManager } = await import('./src/services/tenantManager.js');
  const { prisma: tenantPrisma, pool } = await tenantManager.getTenantClient(tenant.slug);
  
  tenantContext.run({ prisma: tenantPrisma, pool, tenantSlug: tenant.slug }, async () => {
    try {
      const conditions = [
        {
          OR: [
            { fileHash: 'abc' },
            { originalName: 'test.pdf', fileSize: 100 }
          ]
        },
        {
          OR: [
            { fileHash: 'def' },
            { originalName: 'test2.pdf', fileSize: 200 }
          ]
        }
      ];
      console.log("Running findMany...");
      const docs = await tenantPrisma.document.findMany({
        where: { OR: conditions },
        select: { id: true, originalName: true, status: true, createdAt: true, fileHash: true, fileSize: true },
      });
      console.log("Docs:", docs);
    } catch (e) {
      console.error("Error:", e);
    } finally {
      process.exit(0);
    }
  });
}
test();
