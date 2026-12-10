import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { systemPrisma } from '../../src/config/database.js';
import { getDomainConfig, saveDomainConfig, applyAllConfigsToEnv } from '../../src/services/systemConfig.js';

/**
 * BL-001 — systemConfig: config provider DB-first idratata in process.env.
 * Verifica: salvataggio + mascheramento secret, merge (secret mascherato = invariato),
 * idratazione di process.env dai valori salvati. Solo system schema (no tenant/app/redis).
 */
describe('BL-001 — systemConfig (config provider DB-first)', () => {
  const ENV_KEYS = ['ANTHROPIC_API_KEY', 'DEFAULT_LLM_PROVIDER', 'DEFAULT_LLM_MODEL'];
  const savedEnv = {};

  beforeAll(() => {
    for (const k of ENV_KEYS) savedEnv[k] = process.env[k];
  });

  afterAll(async () => {
    for (const k of ENV_KEYS) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
    await systemPrisma.systemSettings
      .deleteMany({ where: { key: { in: ['LLM_CONFIG', 'OCR_CONFIG', 'BLOB_CONFIG'] } } })
      .catch(() => {});
    await systemPrisma.$disconnect().catch(() => {});
  });

  it('salva e rilegge la config con i secret mascherati', async () => {
    const cfg = await saveDomainConfig('llm', {
      provider: 'claude',
      defaultModel: 'claude-sonnet',
      anthropicKey: 'sk-ant-secretXYZ9',
    });
    expect(cfg.provider).toBe('claude');
    expect(cfg.anthropicKey).toMatch(/^••••/);
    expect(cfg.anthropicKey).not.toContain('secret'); // mai il valore in chiaro

    const masked = await getDomainConfig('llm', { masked: true });
    expect(masked.anthropicKey).toMatch(/^••••/);
    const raw = await getDomainConfig('llm', { masked: false });
    expect(raw.anthropicKey).toBe('sk-ant-secretXYZ9'); // in chiaro solo con masked:false
  });

  it('merge: un secret lasciato mascherato dall’UI resta invariato', async () => {
    const maskedKey = (await getDomainConfig('llm', { masked: true })).anthropicKey;
    await saveDomainConfig('llm', { provider: 'openai', anthropicKey: maskedKey });
    const raw = await getDomainConfig('llm', { masked: false });
    expect(raw.provider).toBe('openai');
    expect(raw.anthropicKey).toBe('sk-ant-secretXYZ9'); // non sovrascritto dalla maschera
  });

  it('applyAllConfigsToEnv idrata process.env dai valori salvati (DB → env)', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    process.env.DEFAULT_LLM_PROVIDER = 'placeholder';
    await applyAllConfigsToEnv();
    expect(process.env.ANTHROPIC_API_KEY).toBe('sk-ant-secretXYZ9');
    expect(process.env.DEFAULT_LLM_PROVIDER).toBe('openai');
  });
});
