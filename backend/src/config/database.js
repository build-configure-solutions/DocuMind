import { PrismaClient as SystemClient } from '@prisma/client/system/index.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';
import pg from 'pg';
import pgvector from 'pgvector/pg';

const log = getLogger('database');

// systemPrisma: pool ridotto — condivide il DB con i client tenant
// connection_limit=3: sufficiente per route superadmin (sequenziali, non parallele)
const systemUrl = (() => {
  try {
    const u = new URL(process.env.DATABASE_URL);
    u.searchParams.set('connection_limit', '20');
    u.searchParams.set('pool_timeout', '20');
    return u.toString();
  } catch {
    return process.env.DATABASE_URL;
  }
})();

export const systemPrisma = new SystemClient({
  datasources: { db: { url: systemUrl } },
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

export const prisma = new Proxy({}, {
  get(target, prop) {
    const store = tenantContext.getStore();
    if (!store || !store.prisma) {
      if (prop === 'then') return undefined; // Promise resolution safety
      throw new Error(`Prisma Client accessed outside of Tenant Context for prop: ${String(prop)}`);
    }
    const value = store.prisma[prop];
    return typeof value === 'function' ? value.bind(store.prisma) : value;
  }
});

export const pool = new Proxy({}, {
  get(target, prop) {
    const store = tenantContext.getStore();
    if (!store || !store.pool) {
      if (prop === 'then') return undefined;
      throw new Error(`Pool accessed outside of Tenant Context for prop: ${String(prop)}`);
    }
    const value = store.pool[prop];
    return typeof value === 'function' ? value.bind(store.pool) : value;
  }
});

// Fase 5 — routing letture su read-replica. `readPrisma`/`readPool` puntano al client/pool
// della replica quando REPLICA_DATABASE_URL è attiva; altrimenti ricadono sul primary
// (store.prisma/store.pool) → comportamento invariato. Usare SOLO per letture che tollerano
// il lag di replicazione (analitiche, export di massa, ricerca dell'assistente).
export const readPrisma = new Proxy({}, {
  get(target, prop) {
    const store = tenantContext.getStore();
    const t = store && (store.readPrisma || store.prisma);
    if (!t) {
      if (prop === 'then') return undefined;
      throw new Error(`readPrisma accessed outside of Tenant Context for prop: ${String(prop)}`);
    }
    const value = t[prop];
    return typeof value === 'function' ? value.bind(t) : value;
  }
});

export const readPool = new Proxy({}, {
  get(target, prop) {
    const store = tenantContext.getStore();
    const t = store && (store.readPool || store.pool);
    if (!t) {
      if (prop === 'then') return undefined;
      throw new Error(`readPool accessed outside of Tenant Context for prop: ${String(prop)}`);
    }
    const value = t[prop];
    return typeof value === 'function' ? value.bind(t) : value;
  }
});
