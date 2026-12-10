/**
 * Unit tests — ValidationAgent (plan 1.1)
 *
 * Verifica:
 * 1. Documenti senza business rules → reviewStatus invariato
 * 2. Business rule rispettata → reviewStatus invariato
 * 3. Business rule violata → reviewStatus = BATCH_ANOMALY
 * 4. Una sola regola violata è sufficiente per BATCH_ANOMALY
 * 5. LLM che restituisce JSON malformato → nessun crash
 * 6. businessRulesResults viene salvato in validationResults
 */

import { jest, describe, it, expect, beforeAll, beforeEach } from '@jest/globals';

// ── Mock del database ──────────────────────────────────────────────────────────
const mockUpdate     = jest.fn().mockResolvedValue({});
const mockCreate     = jest.fn().mockResolvedValue({});
const mockFindUnique = jest.fn();
const mockTenantFind = jest.fn().mockResolvedValue(null); // controllabile per-test (metadata tenant)

jest.unstable_mockModule('../../src/config/database.js', () => ({
  prisma: {
    document: {
      findUnique: (...args) => mockFindUnique(...args),
      update:     (...args) => mockUpdate(...args),
    },
    processingLog: {
      create: (...args) => mockCreate(...args),
    },
  },
  // Alcuni moduli (diretti o transitivi) importano anche systemPrisma: in ESM il mock
  // deve fornire TUTTI gli export usati, altrimenti link error "does not provide an export".
  systemPrisma: {
    tenant: { findUnique: (...args) => mockTenantFind(...args) },
  },
}));

// ── Mock del provider LLM (evita chiamate di rete nel costruttore) ─────────────
jest.unstable_mockModule('../../src/services/llm/providerFactory.js', () => ({
  getDefaultProvider: () => ({ completeJSON: jest.fn() }),
  createLLMProvider:  () => ({ completeJSON: jest.fn() }),
}));

// ── Mock CostManager: validate() chiama recordCost() che altrimenti tocca prisma.costRecord ──
jest.unstable_mockModule('../../src/services/costManager.js', () => ({
  CostManager: class { async recordCost() { return { totalCost: 0 }; } },
}));

// ── Mock del logger (evita output di log durante i test) ──────────────────────
jest.unstable_mockModule('../../src/config/logger.js', () => ({
  getLogger: () => ({ info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() }),
  // Anche `logger` è importato come export nominato da alcuni moduli.
  logger: { info: jest.fn(), error: jest.fn(), warn: jest.fn(), debug: jest.fn() },
}));

// ── Import dinamico DOPO il mock ───────────────────────────────────────────────
let ValidationAgent;
let tenantContext;
beforeAll(async () => {
  const mod = await import('../../src/services/validationAgent.js');
  ValidationAgent = mod.ValidationAgent;
  ({ tenantContext } = await import('../../src/context.js'));
});

// ── Helpers ────────────────────────────────────────────────────────────────────
function makeDoc(overrides = {}) {
  return {
    id: 'doc-1',
    finalCategory: 'fattura',
    autoCategory: null,
    rawText: 'Testo originale del documento.',
    extractedFields: { importo: '35000', cig: 'ABC123', scadenza: '31/12/2030' },
    template: null,
    ...overrides,
  };
}

function makeAgent(llmResponse) {
  const agent = new ValidationAgent();
  agent.provider = {
    completeJSON: jest.fn().mockResolvedValue({ data: llmResponse }),
  };
  return agent;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFindUnique.mockResolvedValue(makeDoc());
  mockTenantFind.mockResolvedValue(null);
});

// ─────────────────────────────────────────────────────────────────────────────

describe('ValidationAgent — business rules', () => {

  it('senza businessRules → reviewStatus NON viene impostato', async () => {
    const agent = makeAgent({
      passed: true, score: 95,
      errors: [], warnings: [], suggestions: [], businessRulesResults: [],
    });

    await agent.validate('doc-1');

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.reviewStatus).toBeUndefined();
    expect(updateData.status).toBe('COMPLETED');
    expect(updateData.validationStatus).toBe('PASSED');
  });

  it('business rule rispettata (passed: true) → reviewStatus NON viene impostato', async () => {
    mockFindUnique.mockResolvedValue(makeDoc({
      template: { validationRules: [], businessRules: 'Il CIG è obbligatorio.' },
    }));

    const agent = makeAgent({
      passed: true, score: 100,
      errors: [], warnings: [], suggestions: [],
      businessRulesResults: [
        { rule: 'Il CIG è obbligatorio.', passed: true, message: 'CIG presente: ABC123' },
      ],
    });

    await agent.validate('doc-1');

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.reviewStatus).toBeUndefined();
  });

  it('business rule violata (passed: false) → reviewStatus = BATCH_ANOMALY', async () => {
    mockFindUnique.mockResolvedValue(makeDoc({
      extractedFields: { importo: '55000', cig: '', scadenza: '31/12/2030' },
      template: {
        validationRules: [],
        businessRules: "Il CIG è obbligatorio. L'importo deve essere inferiore a 40.000 €.",
      },
    }));

    const agent = makeAgent({
      passed: false, score: 30,
      errors: [{ field: 'importo', rule: 'business_rule', message: 'Importo supera 40.000 €', severity: 'error' }],
      warnings: [], suggestions: [],
      businessRulesResults: [
        { rule: 'Il CIG è obbligatorio.', passed: false, message: 'Campo CIG vuoto' },
        { rule: "L'importo deve essere inferiore a 40.000 €.", passed: false, message: 'Importo: 55000 > 40000' },
      ],
    });

    await agent.validate('doc-1');

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.reviewStatus).toBe('BATCH_ANOMALY');
    expect(updateData.status).toBe('COMPLETED');
  });

  it('una sola regola violata su N → comunque BATCH_ANOMALY', async () => {
    mockFindUnique.mockResolvedValue(makeDoc({
      template: {
        validationRules: [],
        businessRules: 'La data di scadenza deve essere futura. Il CIG è obbligatorio.',
      },
    }));

    const agent = makeAgent({
      passed: true, score: 70,
      errors: [], warnings: [], suggestions: [],
      businessRulesResults: [
        { rule: 'La data di scadenza deve essere futura.', passed: true,  message: 'OK' },
        { rule: 'Il CIG è obbligatorio.',                  passed: false, message: 'CIG mancante' },
      ],
    });

    await agent.validate('doc-1');

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.reviewStatus).toBe('BATCH_ANOMALY');
  });

  it('LLM risponde null → nessun crash, reviewStatus non impostato', async () => {
    const agent = makeAgent(null);

    await expect(agent.validate('doc-1')).resolves.not.toThrow();

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.status).toBe('COMPLETED');
    expect(updateData.reviewStatus).toBeUndefined();
  });

  // ── Validazione LLM condizionale (cost-opt) ─────────────────────────────────
  /** Esegue validate dentro un tenant context con i metadata indicati. */
  function validateWithMeta(agent, metadata) {
    mockTenantFind.mockResolvedValue({ metadata });
    return tenantContext.run({ tenantSlug: 't1' }, () => agent.validate('doc-1'));
  }

  it("mode 'never' → la validazione LLM NON viene eseguita", async () => {
    const agent = makeAgent({ passed: true, score: 100, errors: [], warnings: [], suggestions: [], businessRulesResults: [] });
    await validateWithMeta(agent, { llmValidationMode: 'never' });
    expect(agent.provider.completeJSON).not.toHaveBeenCalled();
    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.status).toBe('COMPLETED');
  });

  it("mode 'auto' senza business rules → LLM saltato", async () => {
    mockFindUnique.mockResolvedValue(makeDoc({ template: { validationRules: [] } })); // no businessRules
    const agent = makeAgent({ passed: true, score: 100, errors: [], warnings: [], suggestions: [], businessRulesResults: [] });
    await validateWithMeta(agent, { llmValidationMode: 'auto' });
    expect(agent.provider.completeJSON).not.toHaveBeenCalled();
  });

  it("mode 'auto' con business rules → LLM eseguito", async () => {
    mockFindUnique.mockResolvedValue(makeDoc({ template: { validationRules: [], businessRules: 'Il CIG è obbligatorio.' } }));
    const agent = makeAgent({ passed: true, score: 100, errors: [], warnings: [], suggestions: [], businessRulesResults: [{ rule: 'x', passed: true }] });
    await validateWithMeta(agent, { llmValidationMode: 'auto' });
    expect(agent.provider.completeJSON).toHaveBeenCalled();
  });

  it('businessRulesResults viene salvato in validationResults', async () => {
    const bRules = [
      { rule: 'Il CIG è obbligatorio.', passed: true, message: 'Trovato: ABC123' },
    ];
    mockFindUnique.mockResolvedValue(makeDoc({
      template: { validationRules: [], businessRules: 'Il CIG è obbligatorio.' },
    }));

    const agent = makeAgent({
      passed: true, score: 100,
      errors: [], warnings: [], suggestions: [],
      businessRulesResults: bRules,
    });

    await agent.validate('doc-1');

    const updateData = mockUpdate.mock.calls.at(-1)[0].data;
    expect(updateData.validationResults.businessRulesResults).toEqual(bRules);
  });

});
