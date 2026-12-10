import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createLLMProvider } from './llm/providerFactory.js';
import { systemPrisma } from '../config/database.js';
import { skillRegistry } from './skills/SkillRegistry.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('helpService');
let dirName = process.cwd();
try {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    dirName = path.dirname(fileURLToPath(import.meta.url));
  } else if (typeof __dirname !== 'undefined') {
    dirName = __dirname;
  }
} catch (e) {}
const DOCS_DIR = path.resolve(dirName, '../help/docs');

/**
 * Parses the YAML-like frontmatter from a markdown file.
 * Returns { meta, body } where meta is an object of key:value pairs.
 */
function parseFrontmatter(content) {
  // Normalizza BOM + CRLF: su Windows i .md con \r\n non facevano matchare il regex
  // (basato su \n) → il frontmatter finiva nel body e veniva mostrato (#2).
  const normalized = String(content).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return { meta: {}, body: normalized };

  const meta = {};
  for (const line of match[1].split('\n')) {
    const [key, ...rest] = line.split(':');
    if (key && rest.length) {
      const val = rest.join(':').trim().replace(/^["']|["']$/g, '');
      // Parse arrays: [a, b, c]
      if (val.startsWith('[') && val.endsWith(']')) {
        meta[key.trim()] = val.slice(1, -1).split(',').map(s => s.trim());
      } else {
        meta[key.trim()] = isNaN(val) ? val : Number(val);
      }
    }
  }
  return { meta, body: match[2] };
}

/**
 * Loads all markdown docs from DOCS_DIR. Returns array of section objects.
 */
function loadDocs() {
  if (!fs.existsSync(DOCS_DIR)) {
    log.warn({ DOCS_DIR }, 'Help docs directory not found');
    return [];
  }
  const files = fs.readdirSync(DOCS_DIR)
    .filter(f => f.endsWith('.md'))
    .sort();

  return files.map(file => {
    const raw = fs.readFileSync(path.join(DOCS_DIR, file), 'utf-8');
    const { meta, body } = parseFrontmatter(raw);
    return {
      id: meta.id || file.replace('.md', ''),
      title: meta.title || file,
      section: meta.section || 'Generale',
      order: meta.order || 99,
      keywords: Array.isArray(meta.keywords)
        ? meta.keywords
        : (meta.keywords || '').split(',').map(k => k.trim()).filter(Boolean),
      body,
    };
  }).sort((a, b) => a.order - b.order);
}

// Cache docs in memory — reload only once per process start.
// In development, watch the docs directory for changes and auto-invalidate.
let _cachedDocs = null;
function getDocs() {
  if (!_cachedDocs) _cachedDocs = loadDocs();
  return _cachedDocs;
}

if (process.env.NODE_ENV !== 'production' && fs.existsSync(DOCS_DIR)) {
  try {
    fs.watch(DOCS_DIR, { persistent: false }, () => {
      _cachedDocs = null; // invalidate on any change
    });
  } catch {
    // fs.watch not available in all environments — ignore silently
  }
}

// Italian stop words — excluded from body word-frequency scoring to avoid
// common terms ("documenti", "sistema", "pagina"…) dominating the ranking.
const IT_STOP_WORDS = new Set([
  'come', 'cosa', 'dove', 'quando', 'perché', 'quale', 'quali', 'chi',
  'del', 'della', 'dei', 'degli', 'delle', 'dal', 'dalla', 'dai', 'dagli',
  'nel', 'nella', 'nei', 'negli', 'nelle', 'sul', 'sulla', 'sui', 'sugli',
  'per', 'con', 'tra', 'fra', 'una', 'uno', 'gli', 'che', 'non', 'suo',
  'sua', 'suoi', 'sue', 'questo', 'questa', 'questi', 'queste', 'ogni',
  'tutti', 'tutte', 'tutto', 'tutta', 'sono', 'essere', 'viene', 'vengono',
  'può', 'possono', 'deve', 'devono', 'sistema', 'pagina', 'sezione',
  'documenti', 'documento', 'utente', 'utenti', 'disponibile', 'disponibili',
]);

/**
 * Scores docs by relevance to the question using keyword matching.
 * Returns ALL docs sorted by score descending (score may be 0).
 * Caller decides how many to use — we never discard docs here.
 */
function scoreDocsForQuestion(question) {
  const docs = getDocs();
  if (!docs.length) return [];

  const qLower = question.toLowerCase();
  // Strip stop words from word-frequency scoring
  const qWords = qLower
    .split(/\s+/)
    .filter(w => w.length > 2 && !IT_STOP_WORDS.has(w));

  return docs
    .map(doc => {
      let score = 0;
      // Frontmatter keyword match — highest signal (weight 4 each)
      for (const kw of doc.keywords) {
        const kwLower = kw.toLowerCase();
        // Exact inclusion in query
        if (qLower.includes(kwLower)) { score += 4; continue; }
        // Or any query word starts with the keyword stem (≥4 chars)
        if (kwLower.length >= 4 && qWords.some(w => w.startsWith(kwLower.slice(0, 4)))) score += 2;
      }
      // Query words that match keywords (reverse direction)
      for (const qw of qWords) {
        if (qw.length < 4) continue;
        if (doc.keywords.some(kw => kw.toLowerCase().startsWith(qw.slice(0, 4)))) score += 2;
      }
      // Title contains a meaningful query word
      const titleLower = doc.title.toLowerCase();
      for (const qw of qWords) {
        if (qw.length >= 4 && titleLower.includes(qw.slice(0, 4))) score += 2;
      }
      // Body word frequency — capped, stop-words already removed
      const bodyLower = doc.body.toLowerCase();
      for (const word of qWords) {
        if (word.length < 4) continue;
        const stem = word.slice(0, Math.max(4, word.length - 2)); // rough Italian stem
        const count = (bodyLower.match(new RegExp(stem, 'g')) || []).length;
        score += Math.min(count * 0.15, 1.5);
      }

      return { doc, score };
    })
    .sort((a, b) => b.score - a.score);
}

/**
 * Builds the context block injected into the LLM prompt.
 *
 * Strategy: always include the FULL manual (corpus is small, ~20 docs / ~20k chars).
 * Keyword-scored docs are placed first so the LLM sees the most relevant sections
 * near the top of the context window, but nothing is ever omitted.
 */
function buildContext(scoredDocs, currentPage) {
  const pageHint = currentPage
    ? `L'utente sta guardando la pagina: **${currentPage}**.\n\n`
    : '';

  // scoredDocs is already sorted best-first; extract raw docs
  const orderedDocs = scoredDocs.map(s => s.doc);

  const docsText = orderedDocs
    .map(d => `## ${d.title}\n${d.body}`)
    .join('\n\n---\n\n');

  return `${pageHint}MANUALE COMPLETO DOCUMIND AI (sezioni ordinate per pertinenza):\n\n${docsText}`;
}

/**
 * Reads the help copilot provider config from SystemSettings.
 * Defaults to 'ollama' to avoid cloud API costs for the in-app help chat.
 */
async function getHelpProviderConfig() {
  try {
    const rows = await systemPrisma.systemSettings.findMany({
      where: { key: { in: ['helpCopilotProvider', 'helpCopilotModel'] } },
    });
    const map = Object.fromEntries(rows.map(r => [r.key, r.value]));
    return {
      provider: map.helpCopilotProvider || 'ollama',
      model: map.helpCopilotModel || null,
    };
  } catch {
    return { provider: 'ollama', model: null };
  }
}

/**
 * Main help copilot: answers a question using keyword-retrieved docs + LLM.
 * @param {string} question          - user question
 * @param {string} currentPage       - current page name (e.g. "BatchPage")
 * @param {Array}  history           - previous messages [{role, content}]
 * @param {string} providerOverride  - optional explicit provider name (overrides saved setting)
 * @param {string} ollamaBaseUrl     - tenant-specific Ollama endpoint (from tenant metadata)
 */
export async function askHelp(question, currentPage = '', history = [], providerOverride = null, ollamaBaseUrl = null) {
  // Score all docs; best matches float to the top but ALL are included in context
  const scoredDocs = scoreDocsForQuestion(question);
  // Top-3 by score (score > 0) used for the UI "relevant sections" chips
  const relevantDocs = scoredDocs.filter(s => s.score > 0).slice(0, 3).map(s => s.doc);
  const context = buildContext(scoredDocs, currentPage);

  const systemPrompt = await skillRegistry.load('help/help_copilot');
  const fullSystem = `${systemPrompt}\n\n${context}`;

  // Resolve provider: explicit request override → saved setting → 'ollama' default
  let providerName, model;
  if (providerOverride) {
    providerName = providerOverride;
    model = null;
  } else {
    const config = await getHelpProviderConfig();
    providerName = config.provider;
    model = config.model;
  }

  const providerOpts = {};
  if (model) providerOpts.model = model;
  if (providerName === 'ollama' && ollamaBaseUrl) providerOpts.baseUrl = ollamaBaseUrl;

  const provider = createLLMProvider(providerName, providerOpts);

  // Build message list: history + new question
  const messages = [
    ...history.map(h => ({ role: h.role, content: h.content })),
    { role: 'user', content: question },
  ];

  // Application-level timeout for the copilot — shorter than Ollama's internal 5-min limit.
  // On cold-start (model loading) Ollama can take >60s; we give it 90s before returning
  // a friendly message so the user isn't staring at an infinite spinner.
  const COPILOT_TIMEOUT_MS = parseInt(process.env.COPILOT_TIMEOUT_MS) || 150_000;
  let timedOut = false;
  const timeoutId = setTimeout(() => { timedOut = true; }, COPILOT_TIMEOUT_MS);

  let rawResult;
  try {
    rawResult = await Promise.race([
      provider.complete(messages, {
        systemPrompt: fullSystem,
        maxTokens: parseInt(process.env.COPILOT_MAX_TOKENS) || 600,
        temperature: 0.3,
      }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('COPILOT_TIMEOUT')), COPILOT_TIMEOUT_MS)
      ),
    ]);
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.message === 'COPILOT_TIMEOUT' || err.name === 'AbortError') {
      log.warn({ providerName }, 'Help copilot timed out — Ollama cold-start or model too slow');
      return {
        answer: `⏳ **Il modello sta caricando.** Ollama impiega qualche minuto alla prima richiesta mentre carica il modello in memoria. Riprova tra 20-30 secondi.\n\nSe il problema persiste, verifica che Ollama sia in esecuzione e raggiungibile, oppure cambia provider in **Impostazioni → Provider LLM → Copilot Guida**.`,
        relevantSections: [],
      };
    }
    // Errori Ollama/provider noti → messaggio amichevole (niente 500)
    const m = String(err.message || '');
    if (/model/i.test(m) && /not found/i.test(m)) {
      log.warn({ providerName, err: m }, 'Help copilot: modello LLM non installato');
      return {
        answer: '⚠️ **Modello non disponibile.** Il modello richiesto non è installato in Ollama. Scaricalo da **Impostazioni → Provider LLM → Ollama** (campo «Scarica un modello»), oppure cambia provider/modello del Copilot in **Impostazioni → Copilot Guida**.',
        relevantSections: [],
      };
    }
    if (/ECONN|fetch failed|connect|connection (failed|refused)|network/i.test(m)) {
      log.warn({ providerName, err: m }, 'Help copilot: provider LLM non raggiungibile');
      return {
        answer: '⚠️ **Provider non raggiungibile.** Il servizio LLM del Copilot non risponde. Se usi Ollama, verifica che il container sia avviato (**Impostazioni → Provider LLM → Ollama**); in alternativa passa a un provider cloud in **Impostazioni → Copilot Guida**.',
        relevantSections: [],
      };
    }
    throw err;
  }
  clearTimeout(timeoutId);

  return {
    answer: rawResult.content ?? rawResult.text ?? '',
    relevantSections: relevantDocs.map(d => ({ id: d.id, title: d.title })),
  };
}

/**
 * Returns all help sections (for the Help page index).
 */
export function getHelpSections() {
  return getDocs().map(d => ({
    id: d.id,
    title: d.title,
    section: d.section,
    order: d.order,
    keywords: d.keywords,
    body: d.body,
  }));
}

/**
 * Returns a single section by id.
 */
export function getHelpSection(id) {
  return getDocs().find(d => d.id === id) || null;
}

/**
 * Invalidates the in-memory doc cache (useful for dev hot-reload).
 */
export function reloadDocs() {
  _cachedDocs = null;
  return getDocs();
}
