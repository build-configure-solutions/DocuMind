// Env minime per i test eseguiti senza un .env caricato (progetto "unit").
// Evita il crash all'import dei moduli che leggono process.env al load
// (es. config/database.js istanzia PrismaClient con datasources.db.url).
// Usa "||" così NON sovrascrive l'env reale degli integration test (--env-file=../.env).
process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://test:test@localhost:5432/documind_test?schema=public';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-jwt-secret-min-32-chars-aaaaaaaaaaaaaaaaaaaa';

// Nei test l'app importata NON avvia il worker BullMQ: i test che elaborano documenti via coda
// (pipeline-flow) avviano il proprio worker; altrimenti quelli lasciati attivi dagli altri file
// di test si prendono i job dalla coda Redis condivisa.
process.env.QUEUE_WORKER_DISABLED = process.env.QUEUE_WORKER_DISABLED || 'true';
