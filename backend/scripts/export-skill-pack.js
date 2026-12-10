/**
 * Export Skill Pack — inverso di generate-skill-pack.js.
 *
 * Ricostruisce il pack consolidato (pack.json) leggendo gli artefatti attualmente
 * su disco: categorie, paContext, classify skill e tutte le extract skill. Rende il
 * pack.json la SORGENTE UNICA riproducibile dello Skill Studio:
 *
 *   node scripts/export-skill-pack.js                 # genera src/services/skills/pack/pack.json
 *   node scripts/generate-skill-pack.js pack.json     # rigenera gli artefatti dal pack
 *
 * Le stringhe vengono normalizzate a LF per un pack.json pulito e indipendente dalla
 * piattaforma (su Windows core.autocrlf rende il working tree CRLF). Il test
 * tests/services/skillPack.test.js verifica che pack.json resti allineato agli artefatti.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { CATEGORIES, PACK_LOCALE } from '../src/services/skills/pack/categories.generated.js';
import { PA_CONTEXT_PROMPT } from '../src/services/skills/pack/paContext.generated.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SKILLS_DIR = path.join(REPO_ROOT, 'src', 'services', 'skills');
const EXTRACT_DIR = path.join(SKILLS_DIR, 'extract');
const CLASSIFY_PATH = path.join(SKILLS_DIR, 'classify', 'classify.md');
const OUT_PATH = path.join(SKILLS_DIR, 'pack', 'pack.json');

const PACK_NAME = process.env.PACK_NAME || 'PA Italia + NIS2';

const lf = (s) => String(s ?? '').replace(/\r\n/g, '\n');

const categories = CATEGORIES.map((c) => ({
  id: c.id,
  label: c.label,
  icon: c.icon || '📄',
  area: c.area || 'generici',
  extractSkill: c.extractSkill !== false,
}));

const extractSkills = {};
const missing = [];
for (const c of categories) {
  if (!c.extractSkill) continue;
  const p = path.join(EXTRACT_DIR, `${c.id}.md`);
  if (fs.existsSync(p)) extractSkills[c.id] = lf(fs.readFileSync(p, 'utf-8'));
  else missing.push(c.id);
}

const pack = {
  locale: PACK_LOCALE || 'it-IT',
  meta: { name: PACK_NAME },
  paContext: lf(PA_CONTEXT_PROMPT),
  classifySkill: lf(fs.readFileSync(CLASSIFY_PATH, 'utf-8')),
  categories,
  extractSkills,
};

fs.writeFileSync(OUT_PATH, JSON.stringify(pack, null, 2) + '\n', 'utf-8');

console.log(`✓ pack.json scritto in ${path.relative(REPO_ROOT, OUT_PATH)}`);
console.log(`  • ${categories.length} categorie`);
console.log(`  • ${Object.keys(extractSkills).length} extract skill`);
if (missing.length) console.warn(`  ⚠ extract skill mancanti (categorie extractSkill senza file): ${missing.join(', ')}`);
