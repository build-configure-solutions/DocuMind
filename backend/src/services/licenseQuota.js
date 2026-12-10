import { validateLicense, isLicenseEnforced } from '../middleware/licenseValidator.js';

// Slug del tenant donor di sistema — riservato, non consuma slot di licenza
// (allineato a seed-onprem.js e superadmin.js).
const STARTER_TENANT_SLUG = 'template_library';

/**
 * BL-005 — Applica il limite `maxTenants` della licenza on-prem prima di creare un tenant.
 *
 * No-op (consente) se: non in modalità on-prem, licenza assente/non valida/scaduta, o
 * licenza priva del campo numerico `maxTenants`. Conta solo i tenant OPERATIVI: esclude il
 * donor `template_library` e i tenant non attivi (`isActive:false`) — così un cliente al
 * limite può liberare uno slot archiviando un tenant invece di richiedere una nuova licenza.
 *
 * Passare `tx` (la transazione Prisma) come client per rendere atomici conteggio+create ed
 * evitare la race a cavallo del limite (due create concorrenti che superano insieme il cap).
 *
 * @param {{ tenant: { count: Function } }} client - PrismaClient di sistema o tx Prisma.
 * @throws {Error & {code:'LICENSE_LIMIT_REACHED', current:number, limit:number}} se al limite.
 */
export async function assertTenantQuota(client) {
  if (!isLicenseEnforced()) return;

  const lic = await validateLicense();
  if (!lic.valid || typeof lic.payload?.maxTenants !== 'number') return;

  const count = await client.tenant.count({
    where: { slug: { not: STARTER_TENANT_SLUG }, isActive: true },
  });

  if (count >= lic.payload.maxTenants) {
    const err = new Error(
      `Limite licenza raggiunto: ${count}/${lic.payload.maxTenants} tenant operativi.`
    );
    err.code = 'LICENSE_LIMIT_REACHED';
    err.current = count;
    err.limit = lic.payload.maxTenants;
    throw err;
  }
}
