import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveAppVersion } from '../../src/config/version.js';

describe('resolveAppVersion', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ver-'));
  const pkg = path.join(dir, 'package.json');
  fs.writeFileSync(pkg, JSON.stringify({ version: '4.2.4' }));
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

  test('APP_VERSION impostata prevale', () => {
    expect(resolveAppVersion({ APP_VERSION: 'v4.2.4-onprem-2-gabc' }, [pkg])).toBe('v4.2.4-onprem-2-gabc');
  });
  test('APP_VERSION vuota o "dev" → version di package.json', () => {
    expect(resolveAppVersion({}, [pkg])).toBe('4.2.4');
    expect(resolveAppVersion({ APP_VERSION: '' }, [pkg])).toBe('4.2.4');
    expect(resolveAppVersion({ APP_VERSION: 'dev' }, [pkg])).toBe('4.2.4');
  });
  test('package.json non leggibile → APP_VERSION o "dev"', () => {
    expect(resolveAppVersion({}, [path.join(dir, 'manca.json')])).toBe('dev');
  });
  test('il package.json reale del backend ha una versione', () => {
    expect(resolveAppVersion({}, [path.resolve('package.json')])).toMatch(/^\d+\.\d+\.\d+/);
  });
});
