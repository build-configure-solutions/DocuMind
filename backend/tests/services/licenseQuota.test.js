import { jest, describe, it, expect, beforeEach, afterAll } from '@jest/globals';

// Mock del validatore di licenza: niente chiavi RSA reali né accesso al DB.
jest.unstable_mockModule('../../src/middleware/licenseValidator.js', () => ({
  validateLicense: jest.fn(),
  isLicenseEnforced: (env = process.env) => env.ON_PREMISE_MODE === 'true' && env.LICENSE_ENFORCEMENT === 'true',
}));

const { validateLicense } = await import('../../src/middleware/licenseValidator.js');
const { assertTenantQuota } = await import('../../src/services/licenseQuota.js');

const makeClient = (count) => ({ tenant: { count: jest.fn().mockResolvedValue(count) } });

describe('BL-005 — assertTenantQuota (enforcement maxTenants)', () => {
  const origMode = process.env.ON_PREMISE_MODE;
  const origEnf = process.env.LICENSE_ENFORCEMENT;

  beforeEach(() => {
    jest.clearAllMocks();
    process.env.ON_PREMISE_MODE = 'true';
    process.env.LICENSE_ENFORCEMENT = 'true';
  });
  afterAll(() => {
    if (origMode === undefined) delete process.env.ON_PREMISE_MODE;
    else process.env.ON_PREMISE_MODE = origMode;
    if (origEnf === undefined) delete process.env.LICENSE_ENFORCEMENT;
    else process.env.LICENSE_ENFORCEMENT = origEnf;
  });

  it('no-op se il controllo di licenza è spento (default, versione open source)', async () => {
    delete process.env.LICENSE_ENFORCEMENT;
    const client = makeClient(999);
    await expect(assertTenantQuota(client)).resolves.toBeUndefined();
    expect(validateLicense).not.toHaveBeenCalled();
  });

  it('no-op se NON in modalità on-prem (bypass)', async () => {
    process.env.ON_PREMISE_MODE = 'false';
    const client = makeClient(999);
    await expect(assertTenantQuota(client)).resolves.toBeUndefined();
    expect(validateLicense).not.toHaveBeenCalled();
    expect(client.tenant.count).not.toHaveBeenCalled();
  });

  it('consente la creazione se count < maxTenants', async () => {
    validateLicense.mockResolvedValue({ valid: true, payload: { maxTenants: 5 } });
    const client = makeClient(4);
    await expect(assertTenantQuota(client)).resolves.toBeUndefined();
    // conta solo i tenant operativi: esclude il donor e i non attivi
    expect(client.tenant.count).toHaveBeenCalledWith({
      where: { slug: { not: 'template_library' }, isActive: true },
    });
  });

  it('blocca con LICENSE_LIMIT_REACHED quando count === maxTenants', async () => {
    validateLicense.mockResolvedValue({ valid: true, payload: { maxTenants: 5 } });
    await expect(assertTenantQuota(makeClient(5))).rejects.toMatchObject({
      code: 'LICENSE_LIMIT_REACHED',
      current: 5,
      limit: 5,
    });
  });

  it('blocca anche quando count > maxTenants', async () => {
    validateLicense.mockResolvedValue({ valid: true, payload: { maxTenants: 2 } });
    await expect(assertTenantQuota(makeClient(3))).rejects.toHaveProperty('code', 'LICENSE_LIMIT_REACHED');
  });

  it('no-op se la licenza non è valida', async () => {
    validateLicense.mockResolvedValue({ valid: false, error: 'expired' });
    const client = makeClient(999);
    await expect(assertTenantQuota(client)).resolves.toBeUndefined();
    expect(client.tenant.count).not.toHaveBeenCalled();
  });

  it('no-op se la licenza è valida ma priva di maxTenants', async () => {
    validateLicense.mockResolvedValue({ valid: true, payload: { customer: 'Comune X' } });
    const client = makeClient(999);
    await expect(assertTenantQuota(client)).resolves.toBeUndefined();
    expect(client.tenant.count).not.toHaveBeenCalled();
  });
});
