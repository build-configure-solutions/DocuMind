import { readFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';
import { logger } from '../../config/logger.js';

/**
 * Resolve the skills directory robustly across all execution contexts:
 * - Development (ESM): import.meta.url → src/services/skills/
 * - Bundled CJS (esbuild): __dirname → /app/dist/
 * - Bytecode (bytenode): __dirname → /app/dist/
 * - Fallback: process.cwd() → /app/ → try /app/dist/
 */
function resolveSkillsDir() {
  const candidates = [];

  // 1. Try import.meta.url (ESM development mode)
  try {
    if (typeof import.meta !== 'undefined' && import.meta.url) {
      candidates.push(dirname(fileURLToPath(import.meta.url)));
    }
  } catch (e) {}

  // 2. Try __dirname (CJS / bytecode)
  try {
    if (typeof __dirname !== 'undefined') {
      candidates.push(__dirname);
    }
  } catch (e) {}

  // 3. Explicit fallback paths for Docker on-premise
  candidates.push(join(process.cwd(), 'dist'));
  candidates.push(process.cwd());

  // Pick the first candidate that actually contains skill files
  for (const dir of candidates) {
    if (existsSync(join(dir, 'classify', 'classify.md'))) {
      return dir;
    }
  }

  // Last resort: use first candidate
  return candidates[0] || process.cwd();
}

let _skillsDir = null;

function getSkillsDir() {
  if (!_skillsDir) {
    _skillsDir = resolveSkillsDir();
    logger.info({ skillsDir: _skillsDir }, 'Skills directory resolved');
  }
  return _skillsDir;
}

class SkillRegistry {
  constructor() {
    this._cache = new Map();
  }

  /**
   * Carica una skill da file .md con cache in memoria.
   * @param {string} skillPath - es. 'extract/fattura' o 'classify/classify'
   * @param {object} [vars={}] - variabili da interpolare nel template
   * @returns {Promise<string>} contenuto della skill
   */
  async load(skillPath, vars = {}) {
    const cacheKey = skillPath;

    if (this._cache.has(cacheKey)) {
      return this._interpolate(this._cache.get(cacheKey), vars);
    }

    const skillsDir = getSkillsDir();
    const filePath = join(skillsDir, `${skillPath}.md`);
    try {
      const content = await readFile(filePath, 'utf-8');
      this._cache.set(cacheKey, content);
      logger.debug({ skillPath, filePath }, 'Skill caricata da disco');
      return this._interpolate(content, vars);
    } catch (err) {
      logger.error({ skillPath, filePath, skillsDir, err }, 'Skill non trovata');
      throw new Error(`Skill non trovata: ${skillPath} (cercata in ${filePath})`);
    }
  }

  /**
   * Carica la skill con possibile override da tenant (DocumentTemplate).
   * Cascata: file default → promptTemplate del template (se configurato)
   * @param {string} skillPath
   * @param {object} [vars={}]
   * @param {string|null} [tenantOverride=null] - valore da DocumentTemplate.promptTemplate
   * @returns {Promise<string>}
   */
  async loadWithOverride(skillPath, vars = {}, tenantOverride = null) {
    if (tenantOverride && tenantOverride.trim().length > 0) {
      logger.debug({ skillPath }, 'Uso override prompt tenant');
      return this._interpolate(tenantOverride, vars);
    }
    return this.load(skillPath, vars);
  }

  /** Invalida la cache (utile in sviluppo o dopo aggiornamento skill) */
  clearCache() {
    this._cache.clear();
    logger.info('Cache skill svuotata');
  }

  /** Sostituisce {{variabile}} con i valori forniti */
  _interpolate(template, vars) {
    return template.replace(/\{\{(\w+)\}\}/g, (_, key) =>
      vars[key] !== undefined ? vars[key] : `{{${key}}}`
    );
  }
}

// Singleton condiviso da tutti i servizi
export const skillRegistry = new SkillRegistry();
