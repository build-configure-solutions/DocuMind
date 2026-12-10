import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getAvailableProviders } from '../services/llm/providerFactory.js';
import { getAvailableEngines } from '../services/ocr/engineFactory.js';
import { availableLLMModels, TIERABLE_STEPS } from '../services/llm/modelTiering.js';
import { getModelCatalog } from '../services/modelCatalog.js';
import { systemPrisma } from '../config/database.js';
import { blobStorageService } from '../services/blobStorageService.js';
import { applyDocumentsPolicyUpdate } from '../services/documentScope.js';

const router = Router();

// Helper: get per-tenant metadata
async function _getTenantMeta(tenantSlug) {
  const tenant = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug } });
  return (tenant?.metadata && typeof tenant.metadata === 'object') ? tenant.metadata : {};
}

async function _updateTenantMeta(tenantSlug, patch) {
  const current = await _getTenantMeta(tenantSlug);
  await systemPrisma.tenant.update({
    where: { slug: tenantSlug },
    data: { metadata: { ...current, ...patch } },
  });
}

// Chiavi globali (systemSettings, condivise tra i tenant) che un ADMIN di tenant può
// leggere/scrivere dalla pagina Impostazioni. Esclude di proposito LICENSE_KEY e ogni
// altra chiave sensibile/di sistema: la licenza si gestisce SOLO dal pannello SuperAdmin.
const TENANT_WRITABLE_GLOBAL_KEYS = [
  'defaultLLMProvider',
  'defaultLLMModel',
  'helpCopilotProvider',
  'helpCopilotModel',
];

/**
 * Valida un URL Ollama fornito dall'admin prima di salvarlo (mitigazione SSRF).
 * NB: in on-premise Ollama vive legittimamente su host privati/locali (es. http://ollama:11434,
 * http://localhost:11434), quindi NON blocchiamo gli IP privati. Blocchiamo invece gli schemi
 * non-http(s) e gli endpoint metadata cloud (169.254.0.0/16), che non sono mai host Ollama validi
 * e sono il bersaglio SSRF principale.
 */
function validateOllamaUrl(raw) {
  let u;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false, reason: 'formato URL non valido' };
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    return { ok: false, reason: 'sono ammessi solo http e https' };
  }
  const host = u.hostname.toLowerCase();
  if (host === 'metadata.google.internal' || host.startsWith('169.254.')) {
    return { ok: false, reason: 'host non consentito (endpoint metadata)' };
  }
  return { ok: true };
}

// GET /api/settings/providers - LLM providers status + enabled flag
router.get('/providers', authenticate, async (req, res, next) => {
  try {
    const meta = await _getTenantMeta(req.tenantSlug);
    // Pass the tenant-specific Ollama URL so the connectivity test uses the right endpoint
    const ollamaBaseUrl = meta.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    const providers = await getAvailableProviders({ ollamaBaseUrl });
    const enabledList = meta.enabledLLMProviders || null; // null = all enabled

    const result = providers.map(p => ({
      ...p,
      enabled: enabledList === null ? true : enabledList.includes(p.name),
    }));

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/settings/ocr-engines - OCR engines status + enabled flag
router.get('/ocr-engines', authenticate, async (req, res, next) => {
  try {
    const engines = await getAvailableEngines();
    const meta = await _getTenantMeta(req.tenantSlug);
    const enabledList = meta.enabledOCREngines || null;
    const azureDIModel = meta.azureDIModel || process.env.AZURE_DI_MODEL || 'prebuilt-read';

    const result = engines.map(e => ({
      ...e,
      enabled: enabledList === null ? true : enabledList.includes(e.engine || e.label),
      ...(e.engine === 'azure_di' ? { selectedModel: azureDIModel } : {}),
    }));

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/providers/:name/toggle - ADMIN: enable/disable a provider for this tenant
router.put('/providers/:name/toggle', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { name } = req.params;
    const { enabled } = req.body;

    const allProviders = await getAvailableProviders();
    const allNames = allProviders.map(p => p.name);

    const meta = await _getTenantMeta(req.tenantSlug);
    let enabledList = meta.enabledLLMProviders || [...allNames];

    if (enabled) {
      if (!enabledList.includes(name)) enabledList.push(name);
    } else {
      enabledList = enabledList.filter(n => n !== name);
      if (enabledList.length === 0) {
        return res.status(400).json({ error: 'Almeno un provider LLM deve rimanere abilitato' });
      }
    }

    await _updateTenantMeta(req.tenantSlug, { enabledLLMProviders: enabledList });
    res.json({ enabledProviders: enabledList });
  } catch (err) {
    next(err);
  }
});

// ── Ollama: avvio container GUIDATO (no Docker socket) + gestione modelli dalla UI ──
// Il download del modello passa dalla HTTP API di Ollama (/api/pull), non da Docker.
function _ollamaBaseUrl(meta) {
  return (meta?.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434').replace(/\/$/, '');
}
// Stato del download in corso (in-memory; l'api gira come singola istanza)
let _ollamaPull = null; // { active, name, status, completed, total, percent, error, done }

// GET /api/settings/ollama/status — raggiungibilità del container + modelli installati
router.get('/ollama/status', authenticate, async (req, res, next) => {
  try {
    const meta = await _getTenantMeta(req.tenantSlug);
    const baseUrl = _ollamaBaseUrl(meta);
    try {
      const r = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(3500) });
      if (!r.ok) return res.json({ reachable: false, baseUrl, models: [] });
      const data = await r.json();
      const models = (data.models || []).map(m => ({ name: m.name, size: m.size }));
      res.json({ reachable: true, baseUrl, models });
    } catch {
      res.json({ reachable: false, baseUrl, models: [] });
    }
  } catch (err) { next(err); }
});

// GET /api/settings/ollama/pull-status — progresso del download modello (polling dalla UI)
router.get('/ollama/pull-status', authenticate, (req, res) => {
  res.json(_ollamaPull || { active: false, done: false });
});

// DELETE /api/settings/ollama/models?name=... — ADMIN: rimuove un modello (libera risorse)
router.delete('/ollama/models', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const name = String(req.query.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nome modello mancante' });
    const meta = await _getTenantMeta(req.tenantSlug);
    const baseUrl = _ollamaBaseUrl(meta);
    const r = await fetch(`${baseUrl}/api/delete`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: name }), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      if (r.status === 404) return res.status(404).json({ error: 'Modello non trovato' });
      const txt = await r.text().catch(() => '');
      return res.status(502).json({ error: `Ollama: ${r.status} ${txt.slice(0, 120)}` });
    }
    res.json({ deleted: true, name });
  } catch (err) {
    if (err?.name === 'TimeoutError' || /fetch failed|ECONN/i.test(String(err?.message))) {
      return res.status(503).json({ error: 'Container Ollama non raggiungibile.' });
    }
    next(err);
  }
});

// DELETE /api/settings/ollama/models?name=... — ADMIN: rimuove un modello installato (libera spazio)
router.delete('/ollama/models', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const name = String(req.query?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nome modello obbligatorio' });
    const meta = await _getTenantMeta(req.tenantSlug);
    const baseUrl = _ollamaBaseUrl(meta);
    const r = await fetch(`${baseUrl}/api/delete`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, model: name }),
    });
    if (!r.ok) { const t = await r.text().catch(() => ''); return res.status(502).json({ error: `Ollama: ${r.status} ${String(t).slice(0, 120)}` }); }
    res.json({ deleted: true, name });
  } catch (err) {
    if (/ECONN|fetch failed|connect/i.test(String(err.message))) return res.status(503).json({ error: 'Container Ollama non raggiungibile.' });
    next(err);
  }
});

// POST /api/settings/ollama/pull — ADMIN: scarica un modello (fire-and-forget + polling)
router.post('/ollama/pull', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name || !/^[a-zA-Z0-9._:/-]+$/.test(name)) return res.status(400).json({ error: 'Nome modello non valido' });
    if (_ollamaPull && _ollamaPull.active) return res.status(409).json({ error: `Download gia' in corso: ${_ollamaPull.name}` });
    const meta = await _getTenantMeta(req.tenantSlug);
    const baseUrl = _ollamaBaseUrl(meta);
    // Il container deve essere gia' avviato (avvio guidato via docker compose)
    try { const t = await fetch(`${baseUrl}/api/tags`, { signal: AbortSignal.timeout(3000) }); if (!t.ok) throw new Error('unreachable'); }
    catch { return res.status(503).json({ error: 'Container Ollama non raggiungibile: avvialo prima (docker compose --profile local-llm up -d ollama).' }); }

    _ollamaPull = { active: true, name, status: 'avvio', completed: 0, total: 0, percent: 0, error: null, done: false };
    res.status(202).json({ started: true, name });

    // Download in background: legge lo stream ndjson di /api/pull e aggiorna _ollamaPull
    (async () => {
      try {
        const r = await fetch(`${baseUrl}/api/pull`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, stream: true }),
        });
        if (!r.ok || !r.body) { _ollamaPull = { ..._ollamaPull, active: false, done: true, error: `Ollama ha risposto ${r.status}` }; return; }
        let buf = '';
        for await (const chunk of r.body) {
          buf += Buffer.from(chunk).toString('utf8');
          let nl;
          while ((nl = buf.indexOf('\n')) >= 0) {
            const line = buf.slice(0, nl).trim(); buf = buf.slice(nl + 1);
            if (!line) continue;
            let obj; try { obj = JSON.parse(line); } catch { continue; }
            if (obj.error) { _ollamaPull = { ..._ollamaPull, error: obj.error }; continue; }
            const total = obj.total || _ollamaPull.total || 0;
            const completed = obj.completed || (obj.status === 'success' ? total : _ollamaPull.completed);
            _ollamaPull = {
              ..._ollamaPull,
              status: obj.status || _ollamaPull.status,
              total, completed,
              percent: total ? Math.min(100, Math.round((completed / total) * 100)) : (obj.status === 'success' ? 100 : _ollamaPull.percent),
            };
          }
        }
        _ollamaPull = { ..._ollamaPull, active: false, done: true, status: _ollamaPull.error ? 'errore' : 'completato', percent: _ollamaPull.error ? _ollamaPull.percent : 100 };
      } catch (e) {
        _ollamaPull = { ..._ollamaPull, active: false, done: true, error: e.message };
      }
    })();
  } catch (err) { next(err); }
});

// PUT /api/settings/ocr-engines/:engine/toggle - ADMIN: enable/disable OCR engine
router.put('/ocr-engines/:engine/toggle', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { engine } = req.params;
    const { enabled } = req.body;

    const allEngines = await getAvailableEngines();
    const allKeys = allEngines.map(e => e.engine || e.label);

    const meta = await _getTenantMeta(req.tenantSlug);
    let enabledList = meta.enabledOCREngines || [...allKeys];

    if (enabled) {
      if (!enabledList.includes(engine)) enabledList.push(engine);
    } else {
      enabledList = enabledList.filter(k => k !== engine);
      if (enabledList.length === 0) {
        return res.status(400).json({ error: 'Almeno un motore OCR deve rimanere abilitato' });
      }
    }

    await _updateTenantMeta(req.tenantSlug, { enabledOCREngines: enabledList });
    res.json({ enabledEngines: enabledList });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/ollama-url - ADMIN: configure Ollama base URL for this tenant
router.put('/ollama-url', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { url } = req.body;
    if (!url) return res.status(400).json({ error: 'url is required' });
    const trimmed = url.trim();
    const check = validateOllamaUrl(trimmed);
    if (!check.ok) {
      return res.status(400).json({ error: `URL Ollama non valido: ${check.reason}` });
    }
    await _updateTenantMeta(req.tenantSlug, { ollamaBaseUrl: trimmed });
    res.json({ ollamaBaseUrl: trimmed });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/azure-di-model - ADMIN: configure Azure DI model for this tenant
router.put('/azure-di-model', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { model } = req.body;
    const allowed = ['prebuilt-read', 'prebuilt-layout', 'prebuilt-invoice', 'prebuilt-receipt', 'prebuilt-idDocument'];
    if (!model || !allowed.includes(model)) {
      return res.status(400).json({ error: `Modello non valido. Valori ammessi: ${allowed.join(', ')}` });
    }
    await _updateTenantMeta(req.tenantSlug, { azureDIModel: model });
    res.json({ azureDIModel: model });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/validation-raw-text-limit - ADMIN: max chars of rawText sent to LLM during validation
router.put('/validation-raw-text-limit', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const limit = parseInt(req.body.limit);
    if (isNaN(limit) || limit < 500 || limit > 50000) {
      return res.status(400).json({ error: 'Il limite deve essere un numero tra 500 e 50.000 caratteri' });
    }
    await _updateTenantMeta(req.tenantSlug, { validationRawTextLimit: limit });
    res.json({ validationRawTextLimit: limit });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/classification-raw-text-limit - ADMIN: max chars of rawText sent to LLM during classification
router.put('/classification-raw-text-limit', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const limit = parseInt(req.body.limit);
    if (isNaN(limit) || limit < 500 || limit > 50000) {
      return res.status(400).json({ error: 'Il limite deve essere un numero tra 500 e 50.000 caratteri' });
    }
    await _updateTenantMeta(req.tenantSlug, { classificationRawTextLimit: limit });
    res.json({ classificationRawTextLimit: limit });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/template-raw-text-limit - ADMIN: max chars of rawText sent to LLM during template generation
router.put('/template-raw-text-limit', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const limit = parseInt(req.body.limit);
    if (isNaN(limit) || limit < 500 || limit > 50000) {
      return res.status(400).json({ error: 'Il limite deve essere un numero tra 500 e 50.000 caratteri' });
    }
    await _updateTenantMeta(req.tenantSlug, { templateRawTextLimit: limit });
    res.json({ templateRawTextLimit: limit });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/extraction-raw-text-limit - ADMIN: cap chars sent to LLM during extraction (STANDARD).
// 0 = nessun cap (testo completo, comportamento storico). Cost-opt: riduce input token sui doc lunghi.
router.put('/extraction-raw-text-limit', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const limit = parseInt(req.body.limit);
    if (isNaN(limit) || limit < 0 || limit > 200000) {
      return res.status(400).json({ error: 'Il limite deve essere 0 (nessun cap) oppure un numero fino a 200.000 caratteri' });
    }
    await _updateTenantMeta(req.tenantSlug, { extractionRawTextLimit: limit });
    res.json({ extractionRawTextLimit: limit });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/llm-validation-mode - ADMIN: quando eseguire la validazione LLM
//   'always' (default) | 'auto' (solo se il template ha business rules) | 'never'
router.put('/llm-validation-mode', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const mode = String(req.body.mode || '').trim().toLowerCase();
    if (!['always', 'auto', 'never'].includes(mode)) {
      return res.status(400).json({ error: 'mode deve essere "always", "auto" o "never"' });
    }
    await _updateTenantMeta(req.tenantSlug, { llmValidationMode: mode });
    res.json({ llmValidationMode: mode });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/llm-temperature
router.put('/llm-temperature', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { temperature } = req.body;
    await _updateTenantMeta(req.tenantSlug, { llmTemperature: parseFloat(temperature) });
    res.json({ llmTemperature: temperature });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/llm-max-tokens
router.put('/llm-max-tokens', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { maxTokens } = req.body;
    await _updateTenantMeta(req.tenantSlug, { llmMaxTokens: parseInt(maxTokens, 10) });
    res.json({ llmMaxTokens: maxTokens });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/step-models - ADMIN: modello LLM per fase della pipeline (model tiering)
// Body: { models: { classification: { model, provider? }, template: {...}, extraction: {...}, validation: {...} } }
//   - model = '' (stringa vuota) o null → rimuove l'override per quella fase (torna al default)
//   - model deve corrispondere a una voce del CATALOGO MODELLI definito dal SuperAdmin
//     (il tenant sceglie solo da lì); il provider viene preso dalla voce di catalogo.
//   - model = '' → rimuove l'override per quella fase (torna al modello di default).
router.put('/step-models', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const incoming = (req.body && typeof req.body.models === 'object' && req.body.models) || {};
    const meta = await _getTenantMeta(req.tenantSlug);
    const stepModels = { ...(meta.stepModels && typeof meta.stepModels === 'object' ? meta.stepModels : {}) };

    // Catalogo come fonte di verità: il modello scelto DEVE esistere a catalogo.
    const catalog = await getModelCatalog();
    const byModel = new Map(catalog.map((m) => [m.model, m]));

    for (const step of Object.keys(incoming)) {
      if (!TIERABLE_STEPS.includes(step)) {
        return res.status(400).json({ error: `Fase non valida: "${step}". Ammesse: ${TIERABLE_STEPS.join(', ')}` });
      }
      const entry = incoming[step] || {};
      const model = typeof entry.model === 'string' ? entry.model.trim() : '';

      // Vuoto → rimuovi override (torna al modello di default)
      if (!model) {
        delete stepModels[step];
        continue;
      }
      const catEntry = byModel.get(model);
      if (!catEntry) {
        return res.status(400).json({ error: `Modello "${model}" non presente nel Catalogo Modelli per "${step}". Aggiungilo dal pannello SuperAdmin.` });
      }
      // Il provider è quello autorevole della voce di catalogo (ignora un eventuale provider dal client)
      stepModels[step] = { model, provider: catEntry.provider };
    }

    await _updateTenantMeta(req.tenantSlug, { stepModels });
    res.json({ stepModels });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/documents-policy - ADMIN: policy RBAC documenti (own-uploads) + retention Cestino
router.put('/documents-policy', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const current = (await _getTenantMeta(req.tenantSlug)).documentsPolicy || {};
    const updated = applyDocumentsPolicyUpdate(current, req.body);
    await _updateTenantMeta(req.tenantSlug, { documentsPolicy: updated });
    res.json({ documentsPolicy: updated });
  } catch (err) { next(err); }
});

// GET /api/settings - Get all settings including Ollama URL (ADMIN only)
router.get('/', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const [globalSettings, meta] = await Promise.all([
      // Solo le chiavi globali non sensibili: mai esporre LICENSE_KEY o altre chiavi di sistema.
      systemPrisma.systemSettings.findMany({ where: { key: { in: TENANT_WRITABLE_GLOBAL_KEYS } } }),
      _getTenantMeta(req.tenantSlug),
    ]);

    const settingsMap = {};
    for (const s of globalSettings) {
      settingsMap[s.key] = s.value;
    }
    settingsMap.defaultLLMProvider = settingsMap.defaultLLMProvider || process.env.DEFAULT_LLM_PROVIDER || 'claude';
    settingsMap.defaultLLMModel = settingsMap.defaultLLMModel || process.env.DEFAULT_LLM_MODEL || 'claude-sonnet-4-6';
    settingsMap.ollamaBaseUrl = meta.ollamaBaseUrl || process.env.OLLAMA_BASE_URL || 'http://localhost:11434';
    settingsMap.validationRawTextLimit = meta.validationRawTextLimit ?? 3000;
    settingsMap.classificationRawTextLimit = meta.classificationRawTextLimit ?? 10000;
    settingsMap.templateRawTextLimit = meta.templateRawTextLimit ?? 12000;
    settingsMap.extractionRawTextLimit = meta.extractionRawTextLimit ?? 0;
    settingsMap.llmValidationMode = meta.llmValidationMode ?? 'always';
    settingsMap.llmTemperature = meta.llmTemperature ?? 0.1;
    settingsMap.llmMaxTokens = meta.llmMaxTokens ?? 8192;
    settingsMap.azureDIModel = meta.azureDIModel || process.env.AZURE_DI_MODEL || 'prebuilt-read';
    // Help copilot provider (defaults to ollama to avoid cloud API costs)
    settingsMap.helpCopilotProvider = settingsMap.helpCopilotProvider || 'ollama';
    settingsMap.helpCopilotModel = settingsMap.helpCopilotModel || '';
    // Model tiering: override per fase + catalogo modelli (curato dal SuperAdmin, con pricing)
    settingsMap.stepModels = (meta.stepModels && typeof meta.stepModels === 'object') ? meta.stepModels : {};
    settingsMap.modelCatalog = await getModelCatalog();
    settingsMap.availableLLMModels = availableLLMModels(); // listino statico (riferimento)

    // Fase 5: policy RBAC documenti + retention Cestino (per-tenant)
    const dp = (meta.documentsPolicy && typeof meta.documentsPolicy === 'object') ? meta.documentsPolicy : {};
    settingsMap.documentsPolicy = {
      userCanManageOwn: dp.userCanManageOwn !== false,
      userCanDeleteOwn: dp.userCanDeleteOwn !== false,
      trashRetentionDays: Number.isFinite(dp.trashRetentionDays) ? dp.trashRetentionDays : null,
    };

    res.json(settingsMap);
  } catch (err) {
    next(err);
  }
});

// GET /api/settings/storage - stato storage upload (ADMIN only)
router.get('/storage', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const meta = await _getTenantMeta(req.tenantSlug);
    const isAzureAvailable = blobStorageService.isConfigured;

    // storageBackend esplicito salvato, oppure default: blob se disponibile, locale altrimenti
    const storageBackend = meta.storageBackend || (isAzureAvailable ? 'blob' : 'local');

    let status = 'ok';
    let message = isAzureAvailable
      ? `Container "${blobStorageService.containerName}" configurato`
      : 'Filesystem locale attivo';

    if (isAzureAvailable) {
      try {
        await blobStorageService.containerClient.exists();
      } catch (err) {
        status = 'error';
        message = `Errore connessione: ${err.message}`;
      }
    }

    res.json({
      azureAvailable: isAzureAvailable,        // Azure Blob è fisicamente configurato (env var)
      storageBackend,                           // backend scelto dall'admin ('local' | 'blob')
      containerName: isAzureAvailable ? blobStorageService.containerName : null,
      uploadDir: process.env.UPLOAD_DIR || '/app/uploads',
      status,
      message,
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/settings/storage/backend - scegli backend storage ('local' | 'blob') (ADMIN only)
router.put('/storage/backend', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const { backend } = req.body;
    if (!['local', 'blob'].includes(backend)) {
      return res.status(400).json({ error: 'backend deve essere "local" o "blob"' });
    }
    if (backend === 'blob' && !blobStorageService.isConfigured) {
      return res.status(400).json({
        error: 'Azure Blob Storage non disponibile. Impostare AZURE_STORAGE_CONNECTION_STRING nelle variabili d\'ambiente e riavviare il container.',
      });
    }
    await _updateTenantMeta(req.tenantSlug, { storageBackend: backend });
    res.json({ storageBackend: backend });
  } catch (err) {
    next(err);
  }
});

// POST /api/settings/storage/test - testa connessione Azure Blob (ADMIN only)
router.post('/storage/test', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    if (!blobStorageService.isConfigured) {
      return res.json({
        ok: false,
        message: 'Azure Blob Storage non configurato. Impostare AZURE_STORAGE_CONNECTION_STRING nelle variabili d\'ambiente e riavviare il container.',
      });
    }
    const exists = await blobStorageService.containerClient.exists();
    res.json({
      ok: true,
      message: exists
        ? `Container "${blobStorageService.containerName}" raggiungibile e pronto`
        : `Container "${blobStorageService.containerName}" non esiste — verrà creato automaticamente al primo upload`,
    });
  } catch (err) {
    res.json({ ok: false, message: `Errore: ${err.message}` });
  }
});

// PUT /api/settings - Update global system settings (ADMIN only)
router.put('/', authenticate, requireRole('ADMIN'), async (req, res, next) => {
  try {
    const updates = req.body || {};
    // Allowlist: un ADMIN di tenant non può scrivere chiavi di sistema (es. LICENSE_KEY)
    // né chiavi arbitrarie nella tabella globale condivisa.
    const rejected = Object.keys(updates).filter((k) => !TENANT_WRITABLE_GLOBAL_KEYS.includes(k));
    if (rejected.length > 0) {
      return res.status(400).json({
        error: `Chiavi non consentite: ${rejected.join(', ')}. Le impostazioni di sistema (es. licenza) si gestiscono dal pannello SuperAdmin.`,
      });
    }
    for (const [key, value] of Object.entries(updates)) {
      await systemPrisma.systemSettings.upsert({
        where: { key },
        update: { value },
        create: { key, value },
      });
    }
    res.json({ message: 'Settings updated' });
  } catch (err) {
    next(err);
  }
});

export default router;
