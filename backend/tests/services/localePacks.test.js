/**
 * Pack di altri paesi (src/services/skills/packs/<locale>.json, scelti in build con SKILL_PACK)
 * e profilo di lingua dei documenti (src/config/locale.js).
 *
 * Progetto "unit": verifica che i pack siano ben formati e compatibili con il generatore,
 * non la qualità semantica (che richiede un modello reale).
 */
import { readFileSync, readdirSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getLocaleProfile, getOcrLanguages, SUPPORTED_LOCALES, starterTemplatesRecommended } from '../../src/config/locale.js';
import { skillRegistry } from '../../src/services/skills/SkillRegistry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.resolve(__dirname, '../../src/services/skills');
const PACKS_DIR = path.join(SKILLS_DIR, 'packs');
const IT_PACK = JSON.parse(readFileSync(path.join(SKILLS_DIR, 'pack', 'pack.json'), 'utf-8'));
const IT_AREAS = new Set(IT_PACK.categories.map((c) => c.area));

const packFiles = readdirSync(PACKS_DIR).filter((f) => f.endsWith('.json'));

function outputSchema(md) {
  const idx = md.indexOf('Schema:');
  expect(idx).toBeGreaterThan(-1);
  return JSON.parse(md.slice(idx + 'Schema:'.length).trim());
}

function fieldRoots(md) {
  const start = md.indexOf('## Fields');
  const rest = md.slice(start + '## Fields'.length);
  const end = rest.indexOf('\n## ');
  return (end === -1 ? rest : rest.slice(0, end)).split('\n')
    .map((l) => l.trim()).filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).split(':')[0].trim().split('.')[0]);
}

describe('Pack di altri paesi', () => {
  test('ci sono i pack ro-RO ed es-ES', () => {
    expect(packFiles.sort()).toEqual(expect.arrayContaining(['es-ES.json', 'ro-RO.json']));
  });

  describe.each(packFiles)('%s', (file) => {
    const pack = JSON.parse(readFileSync(path.join(PACKS_DIR, file), 'utf-8'));
    const ids = pack.categories.map((c) => c.id);

    test('locale coerente con il nome del file e supportato dal profilo', () => {
      expect(`${pack.locale}.json`).toBe(file);
      expect(SUPPORTED_LOCALES).toContain(pack.locale);
    });

    test('categorie valide, uniche, con "altro" e aree note all\'interfaccia', () => {
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toContain('altro');
      for (const c of pack.categories) {
        expect(c.id).toMatch(/^[a-z0-9_]+$/);
        expect(c.label).toBeTruthy();
        expect(IT_AREAS.has(c.area)).toBe(true);
      }
    });

    test('ogni categoria con extractSkill ha la sua skill, e viceversa', () => {
      const withSkill = pack.categories.filter((c) => c.extractSkill).map((c) => c.id).sort();
      expect(Object.keys(pack.extractSkills).sort()).toEqual(withSkill);
    });

    test('la skill di classificazione elenca tutte le categorie e accetta {{categoriesList}}', () => {
      expect(pack.classifySkill).toContain('{{categoriesList}}');
      for (const id of ids) expect(pack.classifySkill).toContain(`**${id}**`);
    });

    test('le skill di estrazione hanno uno schema JSON valido con tutti i campi dichiarati', () => {
      for (const [id, md] of Object.entries(pack.extractSkills)) {
        const schema = outputSchema(md);
        for (const root of fieldRoots(md)) {
          expect([id, root, root in schema]).toEqual([id, root, true]);
        }
      }
    });

    test('paContext presente', () => {
      expect(pack.paContext.length).toBeGreaterThan(200);
    });
  });
});

describe('Profilo di lingua dei documenti', () => {
  test('default dal pack attivo (PA Italia)', () => {
    expect(getLocaleProfile({}).locale).toBe('it-IT');
    expect(getOcrLanguages({})).toBe('ita+eng');
  });

  test('DOCUMENT_LOCALE sceglie il profilo, anche solo con la lingua', () => {
    expect(getLocaleProfile({ DOCUMENT_LOCALE: 'ro-RO' }).currency).toBe('RON');
    expect(getLocaleProfile({ DOCUMENT_LOCALE: 'es' }).locale).toBe('es-ES');
    expect(getLocaleProfile({ DOCUMENT_LOCALE: 'xx-YY' }).locale).toBe('it-IT');
    expect(getOcrLanguages({ DOCUMENT_LOCALE: 'es-ES' })).toBe('spa+eng');
  });

  test('OCR_LANGUAGES ha la precedenza e scarta i codici non validi', () => {
    expect(getOcrLanguages({ OCR_LANGUAGES: 'ita, ron+spa+eng' })).toBe('ita+ron+spa+eng');
    expect(getOcrLanguages({ OCR_LANGUAGES: 'ita+../x', DOCUMENT_LOCALE: 'ro-RO' })).toBe('ita');
    expect(getOcrLanguages({ OCR_LANGUAGES: '  ', DOCUMENT_LOCALE: 'ro-RO' })).toBe('ron+eng');
  });

  test('la validazione italiana resta quella storica', () => {
    const it = getLocaleProfile({});
    expect(it.validationContext).toBe('Considera il contesto italiano (formati data DD/MM/YYYY, P.IVA, codice fiscale, valuta EUR, ecc.)');
    expect(it.validationRules).toContain('Partita IVA italiana: 11 cifre');
  });

  test.each(SUPPORTED_LOCALES)('la skill di validazione si compone senza segnaposto (%s)', async (locale) => {
    const p = getLocaleProfile({ DOCUMENT_LOCALE: locale });
    const md = await skillRegistry.load('validate/validate', {
      paDescription: p.paDescription, countryRules: p.validationRules, formatChecks: p.formatChecks,
    });
    expect(md).not.toMatch(/\{\{\w+\}\}/);
    if (locale === 'it-IT') {
      // Testo storico invariato (il golden-master della pipeline conta i token del prompt)
      expect(md).toContain('Sei un agente di validazione documentale esperto della Pubblica Amministrazione italiana.');
      expect(md).toContain('La validazione dei documenti PA segue regole precise:\n- Partita IVA italiana');
      expect(md).toContain('2. **Formato**: controlla date, importi, CF, P.IVA, CIG, CUP, IBAN\n');
    }
  });
});

describe('Template starter (PA italiana)', () => {
  it('sono proposti di default solo con documenti in italiano', () => {
    expect(starterTemplatesRecommended({})).toBe(true);
    expect(starterTemplatesRecommended({ DOCUMENT_LOCALE: 'it-IT' })).toBe(true);
    expect(starterTemplatesRecommended({ DOCUMENT_LOCALE: 'ro-RO' })).toBe(false);
    expect(starterTemplatesRecommended({ DOCUMENT_LOCALE: 'es' })).toBe(false);
  });
});
