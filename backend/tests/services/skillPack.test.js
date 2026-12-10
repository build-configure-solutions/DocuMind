/**
 * Validazione dello Skill Pack (categorie + skill di estrazione + classify + regole
 * compliance) e della sincronia con la sorgente consolidata pack.json.
 *
 * Progetto "unit": nessun DB/LLM. Verifica che le skill siano BEN FORMATE e coerenti,
 * non la qualità semantica dell'estrazione (che richiede un modello reale).
 */
import { readFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  CATEGORIES,
  EXTRACT_SKILL_CATEGORY_IDS,
  PACK_LOCALE,
} from '../../src/services/skills/pack/categories.generated.js';
import { PA_CONTEXT_PROMPT } from '../../src/services/skills/pack/paContext.generated.js';
import { skillRegistry } from '../../src/services/skills/SkillRegistry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILLS_DIR = path.resolve(__dirname, '../../src/services/skills');
const EXTRACT_DIR = path.join(SKILLS_DIR, 'extract');
const CLASSIFY_PATH = path.join(SKILLS_DIR, 'classify', 'classify.md');
const PACK_JSON_PATH = path.join(SKILLS_DIR, 'pack', 'pack.json');
const COMPLIANCE_PATH = path.resolve(__dirname, '../../../documentation/nis2_compliance_controls.json');

const lf = (s) => String(s ?? '').replace(/\r\n/g, '\n');

const NIS2_IDS = [
  'policy_sicurezza', 'risk_assessment', 'nomina_ruolo_sicurezza',
  'incident_report', 'piano_continuita', 'questionario_sicurezza_fornitore',
  'certificazione_iso', 'dpa_accordo_trattamento', 'piano_formazione',
];

/** Estrae l'oggetto JSON dello schema sotto "## Output" (dopo "Schema:"). */
function parseOutputSchema(md) {
  const idx = md.indexOf('Schema:');
  expect(idx).toBeGreaterThan(-1);
  const jsonText = md.slice(idx + 'Schema:'.length).trim();
  return JSON.parse(jsonText);
}

/** Estrae i nomi di campo dichiarati nella sezione "## Fields". */
function parseFieldNames(md) {
  const start = md.indexOf('## Fields');
  if (start === -1) return [];
  const rest = md.slice(start + '## Fields'.length);
  const end = rest.indexOf('\n## ');
  const block = end === -1 ? rest : rest.slice(0, end);
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.startsWith('- '))
    .map((l) => l.slice(2).split(':')[0].trim())
    .map((name) => name.split('.')[0]) // dot-notation → radice
    .filter(Boolean);
}

describe('Skill Pack — categorie NIS2', () => {
  test('le 9 categorie NIS2 esistono con area "sicurezza_nis2" e extractSkill', () => {
    const byId = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
    for (const id of NIS2_IDS) {
      expect(byId[id]).toBeDefined();
      expect(byId[id].area).toBe('sicurezza_nis2');
      expect(byId[id].extractSkill).toBe(true);
      expect(byId[id].label).toBeTruthy();
    }
  });

  test('nessun id duplicato e tutti slug validi', () => {
    const ids = CATEGORIES.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-zA-Z0-9_]+$/);
  });

  test('ogni categoria extractSkill ha un file extract/<id>.md caricabile', async () => {
    for (const id of EXTRACT_SKILL_CATEGORY_IDS) {
      expect(existsSync(path.join(EXTRACT_DIR, `${id}.md`))).toBe(true);
      const prompt = await skillRegistry.load(`extract/${id}`, { paContext: 'CTX' });
      expect(prompt.length).toBeGreaterThan(50);
    }
  });
});

describe('Skill Pack — well-formedness skill NIS2', () => {
  test.each(NIS2_IDS)('extract/%s.md: sezioni + schema JSON + Fields coerenti', (id) => {
    const md = readFileSync(path.join(EXTRACT_DIR, `${id}.md`), 'utf-8');
    // sezioni obbligatorie
    expect(md).toContain('## Role');
    expect(md).toContain('## Fields');
    expect(md).toContain('## Output');
    // lo schema di Output deve essere JSON valido
    const schema = parseOutputSchema(md);
    expect(typeof schema).toBe('object');
    // ogni campo dichiarato in Fields deve esistere come chiave nello schema
    const schemaKeys = new Set(Object.keys(schema));
    for (const field of parseFieldNames(md)) {
      expect(schemaKeys.has(field)).toBe(true);
    }
  });

  test('i prompt si assemblano senza placeholder {{...}} residui', async () => {
    for (const id of NIS2_IDS) {
      const prompt = await skillRegistry.load(`extract/${id}`, { paContext: 'CTX' });
      expect(prompt).not.toMatch(/\{\{[a-zA-Z0-9_]+\}\}/);
    }
  });

  test('classify.md elenca tutte le categorie NIS2', () => {
    const classify = readFileSync(CLASSIFY_PATH, 'utf-8');
    for (const id of NIS2_IDS) expect(classify).toContain(`**${id}**`);
  });
});

describe('Skill Pack — regole compliance NIS2', () => {
  const OPERATORS = new Set([
    'not_null', 'is_null', 'equals', 'not_equals', 'gt', 'lt', 'gte', 'lte', 'contains', 'regex',
  ]);
  const SEVERITIES = new Set(['warning', 'error', 'anomaly']);
  const rules = JSON.parse(readFileSync(COMPLIANCE_PATH, 'utf-8'));
  const validIds = new Set(CATEGORIES.map((c) => c.id));

  test('il file regole non è vuoto', () => {
    expect(Array.isArray(rules)).toBe(true);
    expect(rules.length).toBeGreaterThan(0);
  });

  test.each(rules.map((r, i) => [i, r]))('regola #%i ben formata', (_i, r) => {
    expect(r.name).toBeTruthy();
    expect(Array.isArray(r.categories)).toBe(true);
    for (const c of r.categories) expect(validIds.has(c)).toBe(true);
    expect(typeof r.fieldPath).toBe('string');
    expect(OPERATORS.has(r.operator)).toBe(true);
    expect(SEVERITIES.has(r.severity)).toBe(true);
  });
});

describe('Skill Pack — sincronia pack.json ↔ artefatti', () => {
  const pack = JSON.parse(readFileSync(PACK_JSON_PATH, 'utf-8'));

  test('locale e categorie coincidono con categories.generated.js', () => {
    expect(pack.locale).toBe(PACK_LOCALE);
    const expected = CATEGORIES.map((c) => ({
      id: c.id, label: c.label, icon: c.icon, area: c.area, extractSkill: c.extractSkill !== false,
    }));
    expect(pack.categories).toEqual(expected);
  });

  test('paContext e classifySkill coincidono con gli artefatti', () => {
    expect(lf(pack.paContext)).toBe(lf(PA_CONTEXT_PROMPT));
    expect(lf(pack.classifySkill)).toBe(lf(readFileSync(CLASSIFY_PATH, 'utf-8')));
  });

  test('ogni extract skill nel pack coincide col file su disco', () => {
    for (const [id, md] of Object.entries(pack.extractSkills)) {
      const onDisk = lf(readFileSync(path.join(EXTRACT_DIR, `${id}.md`), 'utf-8'));
      expect(lf(md)).toBe(onDisk);
    }
  });

  test('ogni categoria extractSkill è presente nel pack', () => {
    for (const id of EXTRACT_SKILL_CATEGORY_IDS) {
      expect(pack.extractSkills[id]).toBeDefined();
    }
  });
});
