/**
 * Test del connettore SIEM. Progetto "unit", no DB. Include una consegna HTTP reale verso
 * un server locale effimero (prova funzionale senza SIEM esterno).
 */
import http from 'http';
import {
  isSiemEnabled, toEcsEvent, toSyslog, forwardAudit,
} from '../../src/services/siemForwarder.js';

const SAMPLE = {
  timestamp: new Date('2026-06-10T08:30:00Z'),
  actorId: 'u1', actorRole: 'ADMIN', action: 'DELETE_DOCUMENT',
  resourceType: 'Document', resourceId: 'd1', ipAddress: '10.0.0.5',
  userAgent: 'jest', tenantSlug: 'milano', seq: 42n, hash: 'abc123',
};

afterEach(() => {
  for (const k of Object.keys(process.env)) if (k.startsWith('SIEM_')) delete process.env[k];
});

describe('siemForwarder — mapping', () => {
  test('toEcsEvent mappa i campi e converte BigInt seq', () => {
    const e = toEcsEvent(SAMPLE);
    expect(e['event.action']).toBe('DELETE_DOCUMENT');
    expect(e['user.id']).toBe('u1');
    expect(e['user.roles']).toEqual(['ADMIN']);
    expect(e['source.ip']).toBe('10.0.0.5');
    expect(e['documind.seq']).toBe(42);
    expect(typeof e['documind.seq']).toBe('number');
    expect(e['@timestamp']).toBe('2026-06-10T08:30:00.000Z');
    expect(e.message).toContain('DELETE_DOCUMENT Document:d1 by u1');
  });

  test('toSyslog produce un frame RFC5424 con PRI e JSON', () => {
    const line = toSyslog(toEcsEvent(SAMPLE));
    expect(line.startsWith('<110>1 ')).toBe(true);
    expect(line).toContain('documind');
    expect(line).toContain('"event.action":"DELETE_DOCUMENT"');
  });
});

describe('siemForwarder — gating', () => {
  test('isSiemEnabled riflette il flag', () => {
    delete process.env.SIEM_ENABLED;
    expect(isSiemEnabled()).toBe(false);
    process.env.SIEM_ENABLED = 'true';
    expect(isSiemEnabled()).toBe(true);
  });

  test('forwardAudit è no-op (non lancia) se disattivato', async () => {
    delete process.env.SIEM_ENABLED;
    await expect(forwardAudit(SAMPLE)).resolves.toBeUndefined();
  });
});

describe('siemForwarder — consegna HTTP', () => {
  test('consegna l’evento ECS al collector HTTP', async () => {
    let received;
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => { received = { auth: req.headers['x-api-key'], body: JSON.parse(body) }; res.writeHead(200); res.end('ok'); });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const port = server.address().port;

    process.env.SIEM_ENABLED = 'true';
    process.env.SIEM_TRANSPORT = 'http';
    process.env.SIEM_HTTP_URL = `http://127.0.0.1:${port}/collect`;
    process.env.SIEM_HTTP_AUTH_HEADER = 'X-Api-Key: secret123';

    await forwardAudit(SAMPLE);

    expect(received).toBeDefined();
    expect(received.auth).toBe('secret123');
    expect(received.body['event.action']).toBe('DELETE_DOCUMENT');
    expect(received.body['organization.name']).toBe('milano');
    await new Promise((r) => server.close(r));
  });

  test('endpoint irraggiungibile → forwardAudit non lancia', async () => {
    process.env.SIEM_ENABLED = 'true';
    process.env.SIEM_TRANSPORT = 'http';
    process.env.SIEM_HTTP_URL = 'http://127.0.0.1:1/collect'; // porta chiusa
    process.env.SIEM_TIMEOUT_MS = '500';
    await expect(forwardAudit(SAMPLE)).resolves.toBeUndefined();
  });
});
