import { getDefaultProvider, createLLMProvider } from './llm/providerFactory.js';
import { prisma } from '../config/database.js';
import { systemPrisma } from '../config/database.js';
import { runComplianceChecks } from './complianceService.js';
import { tenantContext } from '../context.js';
import { getLogger } from '../config/logger.js';
import { CostManager } from './costManager.js';
import { resolveStepProvider } from './llm/modelTiering.js';
import { skillRegistry } from './skills/SkillRegistry.js';
import { getLocaleProfile } from '../config/locale.js';

/** Vincoli di sintesi per la risposta della validazione AI: tempi e token contenuti, niente troncamenti. */
export const VALIDATION_OUTPUT_LIMITS = `
FORMATO DELLA RISPOSTA (obbligatorio, per tempi e costi contenuti):
- JSON compatto, senza indentazione.
- Al massimo 10 "errors", 10 "warnings" e 5 "suggestions": solo i più rilevanti, nessun duplicato.
- Ogni voce è una frase breve (massimo 25 parole) che cita il campo e il valore interessato.
- NON elencare i campi corretti e non ripetere il contenuto dei campi estratti.
- In "businessRulesResults" il "message" è di massimo 20 parole.`;

const log = getLogger('validationAgent');

/**
 * Validation Agent - Context-aware document validation
 */
export class ValidationAgent {
  constructor(providerName, modelOptions = {}) {
    // Scelta per-run ricordata per il model tiering (risolto in _llmValidation()).
    this._optProvider = providerName;
    this._optModel = modelOptions?.model;
    this.provider = providerName
      ? createLLMProvider(providerName, modelOptions)
      : getDefaultProvider();
  }

  /**
   * Validate a document's extracted fields
   */
  async validate(documentId) {
    const document = await prisma.document.findUnique({
      where: { id: documentId },
      include: { template: true },
    });

    if (!document) throw new Error('Document not found');
    if (!document.extractedFields) throw new Error('No extracted fields to validate');

    const startTime = Date.now();

    await prisma.document.update({
      where: { id: documentId },
      data: { status: 'VALIDATING' },
    });

    // Step 1: Apply template rules (if available)
    const templateResults = document.template?.validationRules
      ? this._applyTemplateRules(document.extractedFields, document.template.validationRules)
      : { errors: [], warnings: [] };

    log.info(
      { documentId, hasTemplate: !!document.template, templateId: document.templateId, hasBusinessRules: !!document.template?.businessRules },
      'Validation starting'
    );

    // Step 2: LLM context-aware validation — eseguita in base alla modalità configurata (cost-opt):
    //   'always' (default) | 'auto' (solo se il template ha business rules) | 'never'.
    // Quando si salta, restano comunque le regole template deterministiche + i compliance check.
    const settings = await this._getTenantSettings();
    const mode = ['auto', 'never'].includes(settings.meta?.llmValidationMode) ? settings.meta.llmValidationMode : 'always';
    const hasBusinessRules = !!document.template?.businessRules;
    const runLlm = mode === 'always' || (mode === 'auto' && hasBusinessRules);

    let llmResponse = null;
    let llmResults;
    if (runLlm) {
      llmResponse = await this._llmValidation(document, settings);
      llmResults = llmResponse.data;
    } else {
      log.info({ documentId, mode, hasBusinessRules }, 'Validazione LLM saltata (cost-opt): solo regole template + compliance');
      llmResults = { passed: true, score: 100, errors: [], warnings: [], suggestions: [], businessRulesResults: [] };
    }

    // Combine results (mutable — compliance and category checks push into these)
    const allErrors = [...templateResults.errors, ...(llmResults.errors || [])];
    const allWarnings = [...templateResults.warnings, ...(llmResults.warnings || [])];
    const suggestions = llmResults.suggestions || [];
    const businessRulesResults = [...(llmResults.businessRulesResults || [])];

    // [P4] Category ≠ template category anomaly
    if (document.template?.category && document.finalCategory &&
        document.template.category !== document.finalCategory) {
      businessRulesResults.push({
        rule: 'Coerenza categoria-template',
        passed: false,
        message: `Categoria documento "${document.finalCategory}" diversa dalla categoria del template assegnato "${document.template.category}" — possibile classificazione errata o template non corretto`,
      });
      log.warn({ documentId, finalCategory: document.finalCategory, templateCategory: document.template.category }, 'Category/template mismatch detected');
    }

    // [P3] Run compliance checks and integrate failures into validation
    let complianceResults = [];
    try {
      complianceResults = await runComplianceChecks(documentId);
      for (const cr of complianceResults) {
        if (cr.passed) continue;
        if (cr.severity === 'error') {
          allErrors.push({ field: cr.name, rule: 'compliance', message: cr.message, severity: 'error', controlId: cr.controlId });
        } else if (cr.severity === 'warning') {
          allWarnings.push({ field: cr.name, rule: 'compliance', message: cr.message, severity: 'warning', controlId: cr.controlId });
        } else {
          // 'anomaly' severity → treated as a failed business rule → triggers BATCH_ANOMALY
          businessRulesResults.push({ rule: `Compliance: ${cr.name}`, passed: false, message: cr.message });
        }
      }
    } catch (compErr) {
      log.warn({ documentId, err: compErr.message }, 'Compliance checks failed during validation — skipping');
    }

    // Tolerate LLM returning "false" as string or 0
    const businessRulesFailed = businessRulesResults.some(r => !r.passed && r.passed !== undefined && r.passed !== null);
    
    // Evaluate auto-approval logic based on compliance
    let newReviewStatus;
    if (complianceResults.length > 0) {
      const complianceFailedCount = complianceResults.filter(r => !r.passed).length;
      if (complianceFailedCount === 0) {
        // Compliance rules evaluated and ALL PASSED -> Override validation rules and Auto-approve
        newReviewStatus = 'APPROVED';
      } else {
        // Compliance rules evaluated and SOME FAILED -> Manual review required
        newReviewStatus = 'BATCH_ANOMALY';
      }
    } else {
      // No compliance rules defined for this document category -> Fallback to original validation logic
      newReviewStatus = businessRulesFailed ? 'BATCH_ANOMALY' : undefined;
    }

    log.info(
      { documentId, businessRulesCount: businessRulesResults.length, businessRulesFailed, newReviewStatus, businessRulesResults },
      'Business rules evaluated'
    );

    const passed = allErrors.length === 0;
    const score = llmResults.score || (passed ? 100 : Math.max(0, 100 - allErrors.length * 20 - allWarnings.length * 5));

    const status = passed
      ? (allWarnings.length > 0 ? 'WARNINGS' : 'PASSED')
      : 'FAILED';

    const validationResults = {
      passed,
      score,
      errors: allErrors,
      warnings: allWarnings,
      suggestions,
      businessRulesResults,
      templateRulesApplied: !!document.template?.validationRules,
    };

    // Update document
    const updateData = {
      validationStatus: status,
      validationResults,
      status: 'COMPLETED',
    };
    if (newReviewStatus) updateData.reviewStatus = newReviewStatus;

    await prisma.document.update({
      where: { id: documentId },
      data: updateData,
    });

    // Log — registra il costo solo se la validazione LLM è stata effettivamente eseguita
    const costManager = new CostManager();
    let costData = { cost: 0 };
    if (llmResponse) {
      costData = await costManager.recordCost(
        documentId,
        null, // Fetched inside CostManager
        'validation',
        llmResponse.provider || this.provider.providerId,
        llmResponse.model || this.provider.config?.model || 'default',
        llmResponse.usage?.inputTokens || 0,
        llmResponse.usage?.outputTokens || 0
      );
    }

    await prisma.processingLog.create({
      data: {
        documentId,
        step: 'validation',
        status: 'completed',
        details: {
          passed,
          score,
          errorsCount: allErrors.length,
          warningsCount: allWarnings.length,
          suggestionsCount: suggestions.length,
          businessRulesFailedCount: businessRulesResults.filter(r => r.passed === false).length,
          complianceChecked: complianceResults.length,
          complianceFailedCount: complianceResults.filter(r => !r.passed).length,
          reviewStatus: newReviewStatus || 'unchanged',
        },
        duration: Date.now() - startTime,
        cost: costData.cost, // Populated by CostManager
      },
    });

    return validationResults;
  }

  /**
   * Apply template-defined validation rules
   */
  _applyTemplateRules(fields, rules) {
    const errors = [];
    const warnings = [];

    for (const rule of (Array.isArray(rules) ? rules : [])) {
      try {
        switch (rule.type) {
          case 'required_field': {
            const value = fields[rule.field];
            if (value === null || value === undefined || value === '') {
              const entry = {
                field: rule.field,
                rule: 'required_field',
                message: rule.message || `Il campo "${rule.field}" è obbligatorio`,
                severity: rule.severity || 'error',
              };
              (rule.severity === 'warning' ? warnings : errors).push(entry);
            }
            break;
          }
          case 'format_check': {
            const value = fields[rule.field];
            if (value && rule.pattern) {
              const regex = new RegExp(rule.pattern);
              if (!regex.test(String(value))) {
                const entry = {
                  field: rule.field,
                  rule: 'format_check',
                  message: rule.message || `Il campo "${rule.field}" non rispetta il formato richiesto`,
                  severity: rule.severity || 'warning',
                  expected: rule.pattern,
                  actual: String(value),
                };
                (rule.severity === 'error' ? errors : warnings).push(entry);
              }
            }
            break;
          }
          case 'cross_reference': {
            if (rule.expression) {
              try {
                // Simple expression evaluation (e.g., "total == net + vat")
                const expr = rule.expression.replace(/([a-zA-Z_]\w*)/g, (match) => {
                  return fields[match] !== undefined ? JSON.stringify(fields[match]) : 'null';
                });
                const result = new Function(`return ${expr}`)();
                if (!result) {
                  errors.push({
                    field: rule.expression,
                    rule: 'cross_reference',
                    message: rule.message || `Verifica incrociata fallita: ${rule.expression}`,
                    severity: rule.severity || 'error',
                  });
                }
              } catch (e) {
                // Skip if expression can't be evaluated
              }
            }
            break;
          }
        }
      } catch (e) {
        log.error({ err: e.message }, 'Error applying rule');
      }
    }

    return { errors, warnings };
  }

  /**
   * LLM-powered context-aware validation
   */
  async _getTenantSettings() {
    let limit = 3000;
    let llmTemperature = 0.1;
    let llmMaxTokens = 8192;
    let meta = null;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
        meta = tenant?.metadata || null;
        const metaLimit = meta?.validationRawTextLimit;
        if (typeof metaLimit === 'number' && metaLimit > 0) limit = metaLimit;
        const metaTemp = meta?.llmTemperature;
        if (typeof metaTemp === 'number') llmTemperature = metaTemp;
        const metaTokens = meta?.llmMaxTokens;
        if (typeof metaTokens === 'number' && metaTokens > 0) llmMaxTokens = metaTokens;
      }
    } catch (_) { /* fallback */ }
    return { limit, llmTemperature, llmMaxTokens, meta };
  }

  async _llmValidation(document, settingsArg = null) {
    const hasBusinessRules = !!document.template?.businessRules;
    const settings = settingsArg || await this._getTenantSettings();
    const rawTextLimit = settings.limit;
    const llmTemperature = settings.llmTemperature;
    // 2048 troncava spesso la risposta (vedi output = 2048 nei CostRecord): con il JSON
    // troncato la validazione AI andava persa in silenzio. Ora l'output è chiesto sintetico
    // (VALIDATION_OUTPUT_LIMITS) e il tetto è più alto come margine.
    const maxTokens = Math.min(settings.llmMaxTokens, 4096);

    // Model tiering: eventuale modello dedicato alla validazione (riusa i metadata già letti).
    this.provider = resolveStepProvider({
      step: 'validation',
      explicitProvider: this._optProvider,
      explicitModel: this._optModel,
      meta: settings.meta,
      fallbackProvider: this.provider,
    });

    const localeProfile = getLocaleProfile();
    const prompt = `CATEGORIA DOCUMENTO: ${document.finalCategory || document.autoCategory || 'sconosciuta'}

CAMPI ESTRATTI:
${JSON.stringify(document.extractedFields, null, 2)}

${document.rawText ? `TESTO ORIGINALE (usa questo per verificare i valori estratti ed evitare allucinazioni):
${document.rawText.substring(0, rawTextLimit)}${document.rawText.length > rawTextLimit ? '\n[...testo troncato...]' : ''}` : ''}

${document.template?.validationRules ? `REGOLE TEMPLATE GIÀ APPLICATE (non ripeterle):
${JSON.stringify(document.template.validationRules, null, 2)}` : ''}

${hasBusinessRules ? `
=== REGOLE BUSINESS OBBLIGATORIE ===
Le seguenti regole DEVONO essere valutate singolarmente sui CAMPI ESTRATTI sopra.
Per ciascuna regola produci UN elemento in "businessRulesResults".

CRITERI DI VALUTAZIONE OBBLIGATORI:
- Se un campo richiesto è null, vuoto, assente o non valorizzato → passed: false (SEMPRE, senza eccezioni)
- Cerca i campi anche negli oggetti annidati del JSON estratto
- Specifica nel "message" il valore trovato o la sua assenza

REGOLE DA VALUTARE:
${document.template.businessRules}

VINCOLO ASSOLUTO: "businessRulesResults" NON può essere vuoto. Ogni regola sopra deve produrre esattamente un elemento nell'array con passed=true o passed=false.
===================================
` : ''}

Analizza i campi estratti e identifica:
- Errori di formato o valori mancanti
- Incoerenze tra campi
- Anomalie o valori sospetti
- Suggerimenti di correzione

${localeProfile.validationContext}
${VALIDATION_OUTPUT_LIMITS}`;

    log.debug({ documentId: document.id, hasBusinessRules, promptLength: prompt.length }, 'LLM validation prompt ready');

    const systemPrompt = await skillRegistry.load('validate/validate', {
      paDescription: localeProfile.paDescription,
      countryRules: localeProfile.validationRules,
      formatChecks: localeProfile.formatChecks,
    });

    const result = await this.provider.completeJSON(prompt, null, {
      systemPrompt,
      temperature: llmTemperature,
      maxTokens,
    });

    let data = result.data || { passed: true, score: 100, errors: [], warnings: [], suggestions: [] };
    if (result.truncated || data?._parseError) {
      // JSON incompleto o illeggibile: la validazione AI non è valutabile. Lo diciamo in
      // chiaro (warning) invece di trattarla come "nessun problema trovato".
      log.warn({ documentId: document.id, truncated: !!result.truncated, parseError: !!data?._parseError }, 'Validazione AI incompleta');
      data = {
        passed: true, score: null, errors: [], suggestions: [], businessRulesResults: [],
        warnings: ['Validazione AI incompleta: la risposta del modello è stata troncata o non è leggibile. Rieseguire la validazione.'],
      };
    }

    return {
      data,
      usage: result.usage,
      provider: result.provider,
      model: result.model
    };
  }
}
