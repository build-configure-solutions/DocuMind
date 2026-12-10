import { describe, it, expect, afterAll } from '@jest/globals';
import request from 'supertest';
import { app } from '../../src/index.js';
import { systemPrisma } from '../../src/config/database.js';

/**
 * SCALE-5a (v1.2) — GET /api/metrics espone metriche Prometheus:
 * metriche di default del processo Node + profondità della coda BullMQ.
 * Verifichiamo formato, presenza dei gauge e il gate opzionale via METRICS_TOKEN.
 */
describe('SCALE-5a — endpoint /api/metrics (Prometheus)', () => {
  afterAll(async () => {
    delete process.env.METRICS_TOKEN;
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('espone metriche Prometheus (processo + coda) in formato text/plain', async () => {
    const res = await request(app).get('/api/metrics');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/plain/);
    expect(res.text).toMatch(/documind_queue_jobs/);            // gauge coda BullMQ
    expect(res.text).toMatch(/process_cpu_user_seconds_total/); // metrica di default
    expect(res.text).toMatch(/nodejs_/);                        // metriche Node di default
  });

  it('con METRICS_TOKEN impostato richiede Authorization: Bearer', async () => {
    process.env.METRICS_TOKEN = 'secret-metrics-token';

    const unauth = await request(app).get('/api/metrics');
    expect(unauth.status).toBe(401);

    const auth = await request(app)
      .get('/api/metrics')
      .set('Authorization', 'Bearer secret-metrics-token');
    expect(auth.status).toBe(200);
    expect(auth.text).toMatch(/documind_queue_jobs/);

    delete process.env.METRICS_TOKEN;
  });
});
