/**
 * softDelete.js — Sprint 2.1
 *
 * Prisma v6 usa $extends (non più $use).
 * $extends restituisce un NUOVO client — tenantManager deve salvare quello esteso.
 *
 * Comportamento:
 *  - findMany / findFirst / count / aggregate / groupBy:
 *      aggiunge WHERE deletedAt IS NULL automaticamente
 *      (a meno che il chiamante non imposti where.deletedAt esplicitamente)
 *  - findUnique / findUniqueOrThrow:
 *      esegue la query normalmente, poi restituisce null/throws se deletedAt è valorizzato
 *  - delete / deleteMany:
 *      NON intercettati — le route li gestiscono esplicitamente con update({ deletedAt })
 *
 * Modelli coperti: Document, User, DocumentTemplate, BatchJob
 */

const SOFT_DELETE_MODELS = new Set(['Document', 'User', 'DocumentTemplate', 'BatchJob']);

/**
 * Wrappa un TenantClient con il filtro soft-delete.
 * @param {import('@prisma/client/tenant').PrismaClient} prismaClient
 * @returns extended client (nuovo oggetto — usare questo, non l'originale)
 */
export function withSoftDelete(prismaClient) {
  return prismaClient.$extends({
    query: {
      $allModels: {
        // ── Letture lista ──────────────────────────────────────────────────
        async findMany({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        async findFirst({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        async findFirstOrThrow({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        async count({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        async aggregate({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        async groupBy({ model, args, query }) {
          if (SOFT_DELETE_MODELS.has(model) && args?.where?.deletedAt === undefined) {
            args = { ...args, where: { ...args?.where, deletedAt: null } };
          }
          return query(args);
        },

        // ── findUnique: non si può modificare where (solo campi unique), ma
        //    si può filtrare il risultato in uscita ──────────────────────────
        async findUnique({ model, args, query }) {
          const result = await query(args);
          if (SOFT_DELETE_MODELS.has(model) && result?.deletedAt != null) {
            // Rispetta override esplicito: se il chiamante ha chiesto deletedAt non null, restituisci
            if (args?.where?.deletedAt !== undefined) return result;
            return null;
          }
          return result;
        },

        async findUniqueOrThrow({ model, args, query }) {
          const result = await query(args);
          if (SOFT_DELETE_MODELS.has(model) && result?.deletedAt != null) {
            if (args?.where?.deletedAt !== undefined) return result;
            throw Object.assign(new Error('Record not found'), { code: 'P2025' });
          }
          return result;
        },
      },
    },
  });
}

// Alias mantenuto per compatibilità con eventuali import precedenti
export const applySoftDeleteMiddleware = () => {
  throw new Error('Usa withSoftDelete(client) invece di applySoftDeleteMiddleware — Prisma v6 richiede $extends');
};
