/**
 * Generate Skill Pack — script lato VENDOR (Skill Studio).
 *
 * Compila un "pack" (categorie + skill classify/extract + paContext) negli artefatti
 * SORGENTE che la build già bakeizza nell'immagine. È il gemello di
 * `export-starter-templates.js` per gli skill.
 *
 * Input: il pack come JSON su STDIN
 *   { locale, meta:{name,...}, paContext, classifySkill, categories[], extractSkills{} }
 *
 * Output (sovrascrive):
 *   src/services/skills/pack/categories.generated.js   (id/label/icon/area/extractSkill)
 *   src/services/skills/pack/paContext.generated.js    (PA_CONTEXT_PROMPT)
 *   src/services/skills/classify/classify.md           (prompt di classificazione)
 *   src/services/skills/extract/<id>.md                (uno per ogni extractSkills[id])
 *
 * NB: NON cancella gli extract/*.md "stale" di un pack precedente (operazione non
 * distruttiva). Sono innocui: categories.generated.js referenzia solo le categorie del
 * pack, quindi getSkillPath non li carica mai.
 *
 * Usage:  cat pack.json | node scripts/generate-skill-pack.js
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');                 // backend/
const SKILLS_DIR = path.join(REPO_ROOT, 'src', 'services', 'skills');
const PACK_DIR = path.join(SKILLS_DIR, 'pack');
const EXTRACT_DIR = path.join(SKILLS_DIR, 'extract');
const CLASSIFY_DIR = path.join(SKILLS_DIR, 'classify');

/** Wrappa una stringa in un template literal JS sicuro (escape di \ ` ${). */
function jsTemplate(str) {
  return '`' + String(str ?? '').replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$\{/g, '\\${') + '`';
}

function genCategories(pack) {
  const cats = (pack.categories || []).map((c) => ({
    id: c.id,
    label: c.label,
    icon: c.icon || '📄',
    area: c.area || 'generici',
    extractSkill: c.extractSkill !== false,
  }));
  return `/**
 * AUTO-GENERATED — non modificare a mano (rigenerato da scripts/generate-skill-pack.js
 * dallo Skill Studio). Pack "${pack.meta?.name || pack.name || ''}" (${pack.locale || ''}).
 *
 * Sorgente unica delle categorie: consumata da constants.js (DOCUMENT_CATEGORIES) e da
 * extractorService.js (VALID_CATEGORIES = quelle con extractSkill:true).
 */

export const PACK_LOCALE = ${JSON.stringify(pack.locale || 'it-IT')};
export const PACK_NAME = ${JSON.stringify(pack.meta?.name || pack.name || 'Pack')};

export const CATEGORIES = ${JSON.stringify(cats, null, 2)};

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const EXTRACT_SKILL_CATEGORY_IDS = CATEGORIES.filter((c) => c.extractSkill).map((c) => c.id);
`;
}

function genPaContext(pack) {
  return `/**
 * AUTO-GENERATED — contesto PA (interpolato come {{paContext}}). Rigenerato da
 * scripts/generate-skill-pack.js. Pack "${pack.meta?.name || pack.name || ''}".
 */

export const PA_CONTEXT_PROMPT = ${jsTemplate(pack.paContext || '')};
`;
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  return Buffer.concat(chunks).toString('utf-8');
}

async function main() {
  // Input: path del pack come argomento (cross-platform, PowerShell non supporta `<`)
  // oppure JSON su STDIN (compat vendor-tool).
  const fileArg = process.argv[2];
  const raw = fileArg ? fs.readFileSync(fileArg, 'utf-8') : await readStdin();
  if (!raw.trim()) throw new Error('Nessun pack ricevuto (né file-arg né STDIN)');
  const pack = JSON.parse(raw);

  if (!Array.isArray(pack.categories) || pack.categories.length === 0) {
    throw new Error('Pack senza categorie — niente da generare');
  }

  for (const dir of [PACK_DIR, EXTRACT_DIR, CLASSIFY_DIR]) fs.mkdirSync(dir, { recursive: true });

  // 1. categorie + 2. paContext (moduli generati)
  fs.writeFileSync(path.join(PACK_DIR, 'categories.generated.js'), genCategories(pack), 'utf-8');
  fs.writeFileSync(path.join(PACK_DIR, 'paContext.generated.js'), genPaContext(pack), 'utf-8');
  console.log(`✓ categories.generated.js (${pack.categories.length} categorie)`);
  console.log('✓ paContext.generated.js');

  // 3. classify skill
  fs.writeFileSync(path.join(CLASSIFY_DIR, 'classify.md'), pack.classifySkill || '', 'utf-8');
  console.log(`✓ classify/classify.md (${(pack.classifySkill || '').length} caratteri)`);

  // 4. extract skill per categoria
  let written = 0;
  for (const [id, md] of Object.entries(pack.extractSkills || {})) {
    if (!/^[a-zA-Z0-9_]+$/.test(id)) { console.warn(`⚠ id non valido come filename, salto: "${id}"`); continue; }
    fs.writeFileSync(path.join(EXTRACT_DIR, `${id}.md`), md ?? '', 'utf-8');
    written++;
  }
  console.log(`✓ extract/*.md (${written} skill di estrazione)`);

  console.log('\n✅ Skill pack generato. Esegui "Build Images" dal vendor-tool (o committa i file) per includerlo nell\'immagine.');
}

main().catch((err) => {
  console.error(`\n❌ Generazione fallita: ${err.message}`);
  process.exit(1);
});
