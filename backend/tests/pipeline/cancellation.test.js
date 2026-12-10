import { jest, describe, test, expect, beforeEach } from '@jest/globals';

/**
 * Cancellazione cooperativa della pipeline. Unit hermetico: prisma in-memory, logger mockato.
 */
let _docs = {};
let _logs = [];

jest.unstable_mockModule('../../src/config/database.js', () => ({
  prisma: {
    document: {
      findUnique: jest.fn(async ({ where }) => (_docs[where.id] ? { ..._docs[where.id] } : null)),
      update: jest.fn(async ({ where, data }) => { _docs[where.id] = { ..._docs[where.id], ...data }; return { ..._docs[where.id] }; }),
    },
    processingLog: {
      create: jest.fn(async ({ data }) => { _logs.push(data); return { id: 'log', ...data }; }),
    },
  },
}));

jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }),
}));

const { isCancelRequested, markCancelled, checkpoint, PipelineCancelledError } =
  await import('../../src/pipeline/cancellation.js');

beforeEach(() => { _docs = {}; _logs = []; });

describe('cancellation', () => {
  test('isCancelRequested riflette cancelRequestedAt', async () => {
    _docs.a = { status: 'EXTRACTING', cancelRequestedAt: null };
    expect(await isCancelRequested('a')).toBe(false);
    _docs.a.cancelRequestedAt = new Date();
    expect(await isCancelRequested('a')).toBe(true);
  });

  test('markCancelled → CANCELLED + log, idempotente', async () => {
    _docs.a = { status: 'EXTRACTING', cancelRequestedAt: new Date() };
    await markCancelled('a');
    expect(_docs.a.status).toBe('CANCELLED');
    expect(_logs.filter((l) => l.step === 'cancelled').length).toBe(1);
    await markCancelled('a'); // già cancellato → no-op
    expect(_logs.filter((l) => l.step === 'cancelled').length).toBe(1);
  });

  test('checkpoint: no-op se stop non richiesto', async () => {
    _docs.a = { status: 'EXTRACTING', cancelRequestedAt: null };
    await expect(checkpoint('a')).resolves.toBeUndefined();
    expect(_docs.a.status).toBe('EXTRACTING');
  });

  test('checkpoint: marca CANCELLED, emette e lancia PipelineCancelledError', async () => {
    _docs.a = { status: 'EXTRACTING', cancelRequestedAt: new Date() };
    const emit = jest.fn();
    await expect(checkpoint('a', emit)).rejects.toBeInstanceOf(PipelineCancelledError);
    expect(_docs.a.status).toBe('CANCELLED');
    expect(emit).toHaveBeenCalledWith('cancelled', 'cancelled', {});
  });

  test('PipelineCancelledError espone il flag cancelled', () => {
    expect(new PipelineCancelledError('a').cancelled).toBe(true);
  });
});
