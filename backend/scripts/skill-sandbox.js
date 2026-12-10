/**
 * Skill Sandbox — runner di test per lo Skill Studio (lato VENDOR).
 *
 * Esegue classify + extract su un testo campione usando ESATTAMENTE la stessa
 * assemblatura prompt di `classifierService`/`extractorService` e lo stesso
 * `providerFactory`, così il test ha alta fedeltà rispetto alla pipeline reale.
 *
 * Input: JSON su STDIN. Output: JSON su STDOUT (riga `__SANDBOX_RESULT__ <json>`).
 *
 * Schema input:
 * {
 *   "sampleText": "testo del documento campione",
 *   "categories": [{ "id": "fattura", "label": "Fattura ..." }, ...],   // per {{categoriesList}}
 *   "classifySkill": "markdown del template classify (con {{categoriesList}})",
 *   "extractSkill": "markdown del template extract per la categoria sotto test",
 *   "extractSkillsByCategory": { "fattura": "markdown...", ... },         // opzionale, prevale su extractSkill
 *   "paContext": "testo PA context",                                       // opzionale ({{paContext}})
 *   "forcedCategory": null,        // se valorizzata, salta la classify e usa questa per l'extract
 *   "dryRun": false,               // true → NON chiama l'LLM, restituisce i prompt assemblati
 *   "providerName": null,          // 'claude' | 'openai' | 'ollama' (default: DEFAULT_LLM_PROVIDER)
 *   "model": null,
 *   "temperature": 0.1,
 *   "maxTokens": 8192
 * }
 *
 * Le credenziali del provider sono lette dall'ambiente (come i servizi reali):
 * il vendor-backend imposta le env var del "provider LLM di test" prima dello spawn.
 */

/** Sostituisce {{variabile}} con i valori forniti (come SkillRegistry._interpolate). */
function interpolate(template, vars) {
  return String(template ?? '').replace(/\{\{(\w+)\}\}/g, (_, key) =>
    vars[key] !== undefined ? vars[key] : `{{${key}}}`
  );
}

function buildCategoriesList(categories = []) {
  return categories.map((c) => `- "${c.id}": ${c.label}`).join('\n');
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf-8').trim();
  if (!raw) throw new Error('Nessun input ricevuto su STDIN');
  return JSON.parse(raw);
}

async function main() {
  const input = await readStdin();
  const {
    sampleText, categories = [], classifySkill, paContext = '',
    extractSkill, extractSkillsByCategory = {}, forcedCategory = null,
    dryRun = false, providerName = null, model = null,
    temperature = 0.1, maxTokens = 8192,
  } = input;

  if (!sampleText) throw new Error('sampleText mancante');

  const categoriesList = buildCategoriesList(categories);
  const classifySystem = interpolate(classifySkill, { paContext, categoriesList });
  const classifyUser = `TESTO DEL DOCUMENTO:\n\n${sampleText}`;

  // ── DRY-RUN: solo assemblatura prompt, nessuna chiamata LLM ──────────────────
  if (dryRun) {
    const cat = forcedCategory || (categories[0]?.id ?? null);
    const extractTpl = (cat && extractSkillsByCategory[cat]) || extractSkill || null;
    const extractSystem = extractTpl ? interpolate(extractTpl, { paContext }) : null;
    const extractUser = `CATEGORIA DOCUMENTO: ${cat ?? 'sconosciuta'}\n\nTESTO DEL DOCUMENTO:\n${sampleText}\n\nEstrai tutti i campi rilevanti in formato JSON strutturato.`;
    return {
      dryRun: true,
      classify: { systemPrompt: classifySystem, userPrompt: classifyUser },
      extract: extractSystem ? { category: cat, systemPrompt: extractSystem, userPrompt: extractUser } : { category: cat, note: 'Nessuno skill di estrazione fornito per questa categoria.' },
    };
  }

  // ── Esecuzione reale via provider ────────────────────────────────────────────
  const { createLLMProvider, getDefaultProvider } = await import('../src/services/llm/providerFactory.js');
  const provider = providerName ? createLLMProvider(providerName, { model }) : getDefaultProvider();

  const out = { provider: provider.providerId, usage: { inputTokens: 0, outputTokens: 0 } };

  // 1) Classify (saltata se forcedCategory)
  let category = forcedCategory;
  if (!forcedCategory) {
    const cls = await provider.completeJSON(classifyUser, null, { systemPrompt: classifySystem, temperature });
    out.classify = cls.data;
    category = cls.data?.category || 'altro';
    out.usage.inputTokens += cls.usage?.inputTokens || 0;
    out.usage.outputTokens += cls.usage?.outputTokens || 0;
  } else {
    out.classify = { category, note: 'classify saltata (forcedCategory)' };
  }
  out.category = category;

  // 2) Extract (skill della categoria risolta)
  const extractTpl = extractSkillsByCategory[category] || extractSkill || null;
  if (!extractTpl) {
    out.extract = { error: `Nessuno skill di estrazione per la categoria "${category}".` };
    return out;
  }
  const extractSystem = interpolate(extractTpl, { paContext });
  const extractUser = `CATEGORIA DOCUMENTO: ${category}\n\nTESTO DEL DOCUMENTO:\n${sampleText}\n\nEstrai tutti i campi rilevanti in formato JSON strutturato.`;
  const ext = await provider.completeJSON(extractUser, null, { systemPrompt: extractSystem, temperature, maxTokens });
  out.extract = ext.data;
  out.usage.inputTokens += ext.usage?.inputTokens || 0;
  out.usage.outputTokens += ext.usage?.outputTokens || 0;

  return out;
}

main()
  .then((result) => {
    // Marker per consentire al vendor-backend di isolare il JSON dal resto dello stdout/log.
    console.log('__SANDBOX_RESULT__ ' + JSON.stringify(result));
    process.exit(0);
  })
  .catch((err) => {
    console.error('__SANDBOX_ERROR__ ' + JSON.stringify({ error: err.message }));
    process.exit(1);
  });
