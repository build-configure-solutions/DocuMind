let API_BASE = import.meta.env.VITE_API_BASE_URL || '';

// Auto-detect on-premise deployments: if the frontend is loaded from a remote IP/domain,
// force relative API calls so they are routed through the Nginx proxy
if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
  API_BASE = '';
}

class ApiClient {
  constructor() {
    this.baseUrl = API_BASE;
  }

  _getHeaders() {
    const headers = { 'Content-Type': 'application/json' };
    const token = localStorage.getItem('documind_token');
    if (token) headers['Authorization'] = `Bearer ${token}`;
    
    // Extract tenantSlug from URL (e.g. /comune-milano/dashboard)
    const pathParts = window.location.pathname.split('/');
    if (pathParts.length > 1 && pathParts[1] !== 'login') {
      if (pathParts[1] === 'superadmin') {
        headers['x-tenant-slug'] = 'system';
      } else {
        headers['x-tenant-slug'] = pathParts[1];
      }
    }
    
    return headers;
  }

  async _request(method, path, body = null, isFormData = false) {
    const url = `${this.baseUrl}${path}`;
    const headers = isFormData ? {} : this._getHeaders();
    if (isFormData) {
      const token = localStorage.getItem('documind_token');
      if (token) headers['Authorization'] = `Bearer ${token}`;
      
      const pathParts = window.location.pathname.split('/');
      if (pathParts.length > 1 && pathParts[1] !== 'login') {
        if (pathParts[1] === 'superadmin') {
          headers['x-tenant-slug'] = 'system';
        } else {
          headers['x-tenant-slug'] = pathParts[1];
        }
      }
    }

    const options = { method, headers };
    if (body && !isFormData) options.body = JSON.stringify(body);
    if (body && isFormData) options.body = body;

    const res = await fetch(url, options);

    // NB: il 401 della login stessa NON deve fare redirect — il reload della pagina
    // di login cancellerebbe il messaggio di errore prima che l'utente lo veda
    // (il form mostra "Invalid credentials" tramite il throw strutturato sotto).
    if (res.status === 401 && path !== '/api/auth/login') {
      localStorage.removeItem('documind_token');
      if (window.location.pathname.startsWith('/superadmin')) {
        window.location.href = '/superadmin/login';
      } else {
        const pathParts = window.location.pathname.split('/');
        if (pathParts.length > 1 && pathParts[1] !== 'login') {
          window.location.href = `/${pathParts[1]}/login`;
        } else {
          window.location.href = '/login';
        }
      }
      throw new Error('Unauthorized');
    }

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: 'Request failed' }));
      
      if (res.status === 403 && err.error === 'LICENSE_EXPIRED') {
        window.dispatchEvent(new CustomEvent('documind:license-expired', { detail: err.message }));
      }

      // Preserva i campi strutturati dell'errore sull'oggetto Error lanciato, così i
      // gestori possono distinguere casi specifici (es. LICENSE_LIMIT_REACHED + current/limit).
      const e = new Error(err.message || err.error || `HTTP ${res.status}`);
      e.status = res.status;
      e.code = err.error;
      e.details = err;
      throw e;
    }

    return res.json();
  }

  // Auth
  login(username, password) { return this._request('POST', '/api/auth/login', { username, password }); }
  getMe() { return this._request('GET', '/api/auth/me'); }
  setup(data) { return this._request('POST', '/api/auth/setup', data); }

  // SuperAdmin
  getTenants() { return this._request('GET', '/api/superadmin/tenants'); }
  createTenant(data) { return this._request('POST', '/api/superadmin/tenants', data); }
  updateTenant(id, data) { return this._request('PATCH', `/api/superadmin/tenants/${id}`, data); }
  getAllTenantTemplates() { return this._request('GET', '/api/superadmin/templates'); }
  copyTemplateToTenants(data) { return this._request('POST', '/api/superadmin/templates/copy', data); }
  /** Copia tutti i template del donor "template_library" su uno o più tenant target.
   *  data: { targetSlugs: string[], mode: 'skip' | 'overwrite' | 'add-suffix' } */
  /** Stato della libreria starter: { locale, donorAvailable, templateCount, recommended }. */
  getStarterTemplatesInfo() { return this._request('GET', '/api/superadmin/templates/starter-info'); }
  applyTemplateLibrary(data) { return this._request('POST', '/api/superadmin/templates/apply-library', data); }
  deleteSuperAdminTemplate(tenantSlug, templateId) { return this._request('DELETE', `/api/superadmin/templates/${tenantSlug}/${templateId}`); }
  toggleTenant(id) { return this._request('PATCH', `/api/superadmin/tenants/${id}/toggle`); }
  archiveTenant(id) { return this._request('PATCH', `/api/superadmin/tenants/${id}/archive`); }
  restoreTenant(id) { return this._request('PATCH', `/api/superadmin/tenants/${id}/restore`); }
  deleteTenant(id) { return this._request('DELETE', `/api/superadmin/tenants/${id}`); }
  getTenantUsers(slug) { return this._request('GET', `/api/superadmin/tenants/${slug}/users`); }
  createTenantUser(slug, data) { return this._request('POST', `/api/superadmin/tenants/${slug}/users`, data); }
  updateTenantUser(slug, userId, data) { return this._request('PATCH', `/api/superadmin/tenants/${slug}/users/${userId}`, data); }
  deleteTenantUser(slug, userId) { return this._request('DELETE', `/api/superadmin/tenants/${slug}/users/${userId}`); }
  resetTenantUserPassword(slug, userId, password) { return this._request('PATCH', `/api/superadmin/tenants/${slug}/users/${userId}/password`, { password }); }
  getSuperAdminAudit(params = {}) { const qs = new URLSearchParams(params).toString(); return this._request('GET', `/api/superadmin/audit${qs ? '?' + qs : ''}`); }
  getLicense() { return this._request('GET', '/api/superadmin/license'); }
  updateLicense(licenseKey) { return this._request('POST', '/api/superadmin/license', { licenseKey }); }
  // System provider config (BL-001) — domain: 'llm' | 'ocr' | 'blob'
  getSystemConfig(domain) { return this._request('GET', `/api/superadmin/system-config/${domain}`); }
  updateSystemConfig(domain, data) { return this._request('POST', `/api/superadmin/system-config/${domain}`, data); }
  testSystemConfig(domain) { return this._request('POST', `/api/superadmin/system-config/${domain}/test`); }
  getModelCatalog() { return this._request('GET', '/api/superadmin/model-catalog'); }
  updateModelCatalog(models) { return this._request('PUT', '/api/superadmin/model-catalog', { models }); }
  getStepDefaults() { return this._request('GET', '/api/superadmin/step-defaults'); }
  updateStepDefaults(models) { return this._request('PUT', '/api/superadmin/step-defaults', { models }); }
  // Branding (white-label)
  getBranding() { return this._request('GET', '/api/branding'); }
  // Tenant directory (pubblico) — landing di selezione tenant
  getTenantDirectory() { return this._request('GET', '/api/tenant-directory'); }
  getSuperAdminBranding() { return this._request('GET', '/api/superadmin/branding'); }
  updateBranding(data) { return this._request('PUT', '/api/superadmin/branding', data); }
  resetBranding() { return this._request('POST', '/api/superadmin/branding/reset'); }

  // Documents
  uploadDocuments(formData) { return this._request('POST', '/api/documents/upload', formData, true); }
  getDocuments(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this._request('GET', `/api/documents${qs ? '?' + qs : ''}`);
  }
  getDocumentCategories() { return this._request('GET', '/api/documents/categories'); }
  getDocument(id) { return this._request('GET', `/api/documents/${id}`); }
  async getDocumentFileBlob(id) {
    const url = `${this.baseUrl}/api/documents/${id}/file`;
    const headers = this._getHeaders();
    const res = await fetch(url, { headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  }
  deleteDocument(id) { return this._request('DELETE', `/api/documents/${id}`); }
  cancelDocument(id) { return this._request('POST', `/api/documents/${id}/cancel`); }
  bulkDeleteDocuments(ids) { return this._request('DELETE', '/api/documents/bulk', { ids }); }
  // Cestino (Fase 5)
  getTrash() { return this._request('GET', '/api/documents/trash'); }
  restoreDocument(id) { return this._request('POST', `/api/documents/${id}/restore`); }
  purgeDocument(id) { return this._request('DELETE', `/api/documents/${id}/purge`); }
  emptyTrash() { return this._request('POST', '/api/documents/trash/empty'); }
  getDocumentIds(params = {}) {
    const qs = new URLSearchParams(params).toString();
    return this._request('GET', `/api/documents/ids${qs ? '?' + qs : ''}`);
  }
  bulkDisposition(ids, action, note) { return this._request('POST', '/api/documents/bulk-disposition', { ids, action, note }); }
  exportDocumentJSON(id) { return this._request('GET', `/api/documents/${id}/export`); }
  bulkExportDocuments(ids) { return this._request('POST', '/api/documents/bulk-export', { ids }); }
  updateDocumentFields(id, fields) { return this._request('PATCH', `/api/documents/${id}/fields`, { fields }); }
  approveDocument(id, note) { return this._request('POST', `/api/documents/${id}/approve`, { note }); }
  setDisposition(id, action, note) { return this._request('POST', `/api/documents/${id}/disposition`, { action, note }); }
  getQueueCounts(params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== '' && v !== false));
    const qs = new URLSearchParams(clean).toString();
    return this._request('GET', `/api/documents/queue-counts${qs ? `?${qs}` : ''}`);
  }

  // Processing
  analyzeDocument(id) { return this._request('POST', `/api/processing/${id}/analyze`); }
  routeDocument(id, choice) { return this._request('POST', `/api/processing/${id}/route`, choice); }
  classifyDocument(id, opts = {}) { return this._request('POST', `/api/processing/${id}/classify`, opts); }
  generateTemplate(id, opts = {}) { return this._request('POST', `/api/processing/${id}/generate-template`, opts); }
  extractFields(id, opts = {}) { return this._request('POST', `/api/processing/${id}/extract`, opts); }
  validateDocument(id, opts = {}) { return this._request('POST', `/api/processing/${id}/validate`, opts); }
  embedDocument(id) { return this._request('POST', `/api/processing/${id}/embed`); }
  runFullPipeline(id, opts = {}) { return this._request('POST', `/api/processing/${id}/full-pipeline`, opts); }
  continueAfterReview(id, opts = {}) { return this._request('POST', `/api/processing/${id}/continue-pipeline`, opts); }
  getProcessingStatus(id) { return this._request('GET', `/api/processing/${id}/status`); }
  bulkRerunPipeline(data) { return this._request('POST', '/api/processing/bulk-rerun', data); }

  // Classification
  getPendingReviews() { return this._request('GET', '/api/classification/pending'); }
  reviewClassification(id, category) { return this._request('PUT', `/api/classification/${id}/review`, { category }); }
  getClassificationStats() { return this._request('GET', '/api/classification/stats'); }
  sendToReview(id, note) { return this._request('POST', `/api/classification/${id}/send-to-review`, { note }); }
  sendReviewerFeedback(id, feedback, action) { return this._request('POST', `/api/classification/${id}/reviewer-feedback`, { feedback, action }); }

  // Templates
  getTemplates() { return this._request('GET', '/api/templates'); }
  getTemplate(id) { return this._request('GET', `/api/templates/${id}`); }
  createTemplate(data) { return this._request('POST', '/api/templates', data); }
  updateTemplate(id, data) { return this._request('PUT', `/api/templates/${id}`, data); }
  deleteTemplate(id) { return this._request('DELETE', `/api/templates/${id}`); }
  assignDocumentTemplate(docId, templateId) { return this._request('PUT', `/api/documents/${docId}/template`, { templateId }); }

  // Costs
  getCostSummary(period = '30d') { return this._request('GET', `/api/costs/summary?period=${period}`); }
  getCostHistory(page = 1) { return this._request('GET', `/api/costs/history?page=${page}`); }
  getPricing() { return this._request('GET', '/api/costs/pricing'); }
  getCostSimulationBaseline(days = 90) { return this._request('GET', `/api/costs/simulation/baseline?days=${days}`); }
  simulateCosts(input) { return this._request('POST', '/api/costs/simulate', input); }
  getSuperAdminCosts(period = '30d') { return this._request('GET', `/api/superadmin/costs?period=${period}`); }
  getSuperAdminCostSimBaseline(source = 'typical', days = 90) { return this._request('GET', `/api/superadmin/cost-simulation/baseline?source=${source}&days=${days}`); }
  superAdminSimulateCosts(input) { return this._request('POST', '/api/superadmin/cost-simulation', input); }
  getCurrencySettings() { return this._request('GET', '/api/superadmin/currency'); }
  updateCurrencySettings(usdEurRate) { return this._request('PUT', '/api/superadmin/currency', { usdEurRate }); }

  // Validation
  getValidationRules(docId) { return this._request('GET', `/api/validation/rules?documentId=${docId}`); }
  getValidationResults(id) { return this._request('GET', `/api/validation/${id}/results`); }
  alertDisposition(id, data) { return this._request('POST', `/api/validation/${id}/alert-disposition`, data); }

  // Assistant
  sendMessage(data) { return this._request('POST', '/api/assistant/chat', data); }
  getSessions() { return this._request('GET', '/api/assistant/sessions'); }
  getSessionHistory(sessionId) { return this._request('GET', `/api/assistant/history/${sessionId}`); }
  deleteSession(sessionId) { return this._request('DELETE', `/api/assistant/history/${sessionId}`); }

  // Dashboard
  getDashboardStats() { return this._request('GET', '/api/dashboard/stats'); }
  getDashboardByAmbito() { return this._request('GET', '/api/dashboard/by-ambito'); }
  getClassificationDistribution() { return this._request('GET', '/api/dashboard/classification-distribution'); }
  getProcessingTimeline(days = 7) { return this._request('GET', `/api/dashboard/processing-timeline?days=${days}`); }
  getCostAnalytics(period = '30d') { return this._request('GET', `/api/dashboard/cost-analytics?period=${period}`); }
  getRecentDocuments() { return this._request('GET', '/api/dashboard/recent-documents'); }

  // Settings
  getProviders() { return this._request('GET', '/api/settings/providers'); }
  getOCREngines() { return this._request('GET', '/api/settings/ocr-engines'); }
  getSettings() { return this._request('GET', '/api/settings'); }
  updateSettings(data) { return this._request('PUT', '/api/settings', data); }
  toggleProvider(name, enabled) { return this._request('PUT', `/api/settings/providers/${encodeURIComponent(name)}/toggle`, { enabled }); }
  toggleOCREngine(engine, enabled) { return this._request('PUT', `/api/settings/ocr-engines/${encodeURIComponent(engine)}/toggle`, { enabled }); }
  updateOllamaUrl(url) { return this._request('PUT', '/api/settings/ollama-url', { url }); }
  updateAzureDIModel(model) { return this._request('PUT', '/api/settings/azure-di-model', { model }); }
  updateValidationRawTextLimit(limit) { return this._request('PUT', '/api/settings/validation-raw-text-limit', { limit }); }
  updateClassificationRawTextLimit(limit) { return this._request('PUT', '/api/settings/classification-raw-text-limit', { limit }); }
  updateTemplateRawTextLimit(limit) { return this._request('PUT', '/api/settings/template-raw-text-limit', { limit }); }
  updateExtractionRawTextLimit(limit) { return this._request('PUT', '/api/settings/extraction-raw-text-limit', { limit }); }
  updateLlmValidationMode(mode) { return this._request('PUT', '/api/settings/llm-validation-mode', { mode }); }
  updateLlmTemperature(temperature) { return this._request('PUT', '/api/settings/llm-temperature', { temperature }); }
  updateLlmMaxTokens(maxTokens) { return this._request('PUT', '/api/settings/llm-max-tokens', { maxTokens }); }
  updateStepModels(models) { return this._request('PUT', '/api/settings/step-models', { models }); }
  updateDocumentsPolicy(policy) { return this._request('PUT', '/api/settings/documents-policy', policy); }
  // Ollama: stato container + gestione modelli dalla UI
  getOllamaStatus() { return this._request('GET', '/api/settings/ollama/status'); }
  pullOllamaModel(name) { return this._request('POST', '/api/settings/ollama/pull', { name }); }
  getOllamaPullStatus() { return this._request('GET', '/api/settings/ollama/pull-status'); }
  deleteOllamaModel(name) { return this._request('DELETE', `/api/settings/ollama/models?name=${encodeURIComponent(name)}`); }
  getStorageStatus() { return this._request('GET', '/api/settings/storage'); }
  setStorageBackend(backend) { return this._request('PUT', '/api/settings/storage/backend', { backend }); }
  testStorageConnection() { return this._request('POST', '/api/settings/storage/test'); }

  // Help & Copilot
  getHelpSections() { return this._request('GET', '/api/help/sections'); }
  getHelpSection(id) { return this._request('GET', `/api/help/sections/${id}`); }
  askHelp(question, currentPage, history, provider) {
    return this._request('POST', '/api/help/ask', { question, currentPage, history, provider });
  }

  // Admin (tenant-level user management)
  getAdminUsers() { return this._request('GET', '/api/admin/users'); }
  createAdminUser(data) { return this._request('POST', '/api/admin/users', data); }
  updateAdminUser(id, data) { return this._request('PUT', `/api/admin/users/${id}`, data); }
  deleteAdminUser(id) { return this._request('DELETE', `/api/admin/users/${id}`); }
  restoreAdminUser(id) { return this._request('PATCH', `/api/admin/users/${id}/restore`); }
  resetAdminUserPassword(id, password) { return this._request('PATCH', `/api/admin/users/${id}/password`, { password }); }
  forceExpireAdminUserPassword(id) { return this._request('PATCH', `/api/admin/users/${id}/force-expire-password`); }
  exportUserData(id) { return this._request('GET', `/api/admin/users/${id}/export-data`); }
  getApiKeys() { return this._request('GET', '/api/admin/api-keys'); }
  createApiKey(data) { return this._request('POST', '/api/admin/api-keys', data); }
  revokeApiKey(id) { return this._request('PATCH', `/api/admin/api-keys/${id}/revoke`); }

  // Audit Log
  getAuditLogs(params = {}) { const qs = new URLSearchParams(params).toString(); return this._request('GET', `/api/audit/logs${qs ? '?' + qs : ''}`); }
  getAuditActions() { return this._request('GET', '/api/audit/actions'); }

  // Catalog
  getCatalogTree() { return this._request('GET', '/api/catalog/tree'); }
  // #7: tipologie (categorie) custom
  getCustomCategories() { return this._request('GET', '/api/catalog/categories'); }
  createCategory(name) { return this._request('POST', '/api/catalog/categories', { name }); }
  deleteCategory(name) { return this._request('DELETE', `/api/catalog/categories?name=${encodeURIComponent(name)}`); }
  // Lotto B: aree Open Space
  getAreas() { return this._request('GET', '/api/catalog/areas'); }
  createArea(data) { return this._request('POST', '/api/catalog/areas', data); }
  updateArea(id, data) { return this._request('PUT', `/api/catalog/areas/${id}`, data); }
  deleteArea(id) { return this._request('DELETE', `/api/catalog/areas/${id}`); }
  getEnti() { return this._request('GET', '/api/catalog/enti'); }
  createEnte(data) { return this._request('POST', '/api/catalog/enti', data); }
  updateEnte(id, data) { return this._request('PUT', `/api/catalog/enti/${id}`, data); }
  deleteEnte(id) { return this._request('DELETE', `/api/catalog/enti/${id}`); }
  getDipartimenti() { return this._request('GET', '/api/catalog/dipartimenti'); }
  createDipartimento(data) { return this._request('POST', '/api/catalog/dipartimenti', data); }
  updateDipartimento(id, data) { return this._request('PUT', `/api/catalog/dipartimenti/${id}`, data); }
  deleteDipartimento(id) { return this._request('DELETE', `/api/catalog/dipartimenti/${id}`); }
  getProgetti(deptId) { return this._request('GET', `/api/catalog/dipartimenti/${deptId}/progetti`); }
  createProgetto(data) { return this._request('POST', '/api/catalog/progetti', data); }
  updateProgetto(id, data) { return this._request('PUT', `/api/catalog/progetti/${id}`, data); }
  deleteProgetto(id) { return this._request('DELETE', `/api/catalog/progetti/${id}`); }
  getFascicoli(projId) { return this._request('GET', `/api/catalog/progetti/${projId}/fascicoli`); }
  createFascicolo(data) { return this._request('POST', '/api/catalog/fascicoli', data); }
  updateFascicolo(id, data) { return this._request('PUT', `/api/catalog/fascicoli/${id}`, data); }
  deleteFascicolo(id) { return this._request('DELETE', `/api/catalog/fascicoli/${id}`); }
  assignDocument(docId, data) { return this._request('PUT', `/api/catalog/documents/${docId}/assign`, data); }
  assignDocumentsBulk(data) { return this._request('PUT', '/api/catalog/documents/assign-bulk', data); }

  // Compliance
  getComplianceControls() { return this._request('GET', '/api/compliance/controls'); }
  createComplianceControl(data) { return this._request('POST', '/api/compliance/controls', data); }
  updateComplianceControl(id, data) { return this._request('PUT', `/api/compliance/controls/${id}`, data); }
  deleteComplianceControl(id) { return this._request('DELETE', `/api/compliance/controls/${id}`); }
  runComplianceControl(id) { return this._request('POST', `/api/compliance/controls/${id}/run`); }
  getComplianceResults(params = {}) { const qs = new URLSearchParams(params).toString(); return this._request('GET', `/api/compliance/results${qs ? '?' + qs : ''}`); }
  getComplianceDocuments(params = {}) { const qs = new URLSearchParams(params).toString(); return this._request('GET', `/api/compliance/documents${qs ? '?' + qs : ''}`); }
  getComplianceDocumentsOk(params = {}) { const qs = new URLSearchParams({ ...params, onlyPassed: 'true' }).toString(); return this._request('GET', `/api/compliance/documents?${qs}`); }
  getComplianceStats() { return this._request('GET', '/api/compliance/stats'); }
  getComplianceFieldPaths(category) { return this._request('GET', `/api/compliance/field-paths${category ? '?category=' + encodeURIComponent(category) : ''}`); }
  getComplianceCategories() { return this._request('GET', '/api/compliance/categories'); }
  getComplianceAmbitoCategories() { return this._request('GET', '/api/compliance/ambito-categories'); }

  // Forensic (Analisi Forense — Fase 1)
  getForensicAnomalies() { return this._request('GET', '/api/forensic/anomalies'); }
  getForensicConfig() { return this._request('GET', '/api/forensic/config'); }
  updateForensicConfig(data) { return this._request('PUT', '/api/forensic/config', data); }
  overrideForensic(id, reason) { return this._request('POST', `/api/forensic/${id}/override`, { reason }); }
  reanalyzeForensic(id) { return this._request('POST', `/api/forensic/${id}/reanalyze`); }

  // Registro Rischi (GRC-lite, N+3)
  getRisks(params = {}) { const qs = new URLSearchParams(params).toString(); return this._request('GET', `/api/risk${qs ? '?' + qs : ''}`); }
  getRiskStats() { return this._request('GET', '/api/risk/stats'); }
  createRisk(data) { return this._request('POST', '/api/risk', data); }
  updateRisk(id, data) { return this._request('PUT', `/api/risk/${id}`, data); }
  deleteRisk(id) { return this._request('DELETE', `/api/risk/${id}`); }

  // Firma digitale PAdES (N+2)
  getSignatureConfig() { return this._request('GET', '/api/signature/config'); }
  signDocument(id, body = {}) { return this._request('POST', `/api/signature/documents/${id}/sign`, body); }
  bulkSignDocuments(ids, body = {}) { return this._request('POST', '/api/signature/documents/bulk-sign', { ids, ...body }); }
  async getSignedBlob(id) {
    const res = await fetch(`${this.baseUrl}/api/signature/documents/${id}/signed`, { headers: this._getHeaders() });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.blob();
  }

  // Batch
  getBatchJobs() { return this._request('GET', '/api/batch'); }
  createBatchJob(data) { return this._request('POST', '/api/batch', data); }
  getBatchJob(id) { return this._request('GET', `/api/batch/${id}`); }
  updateBatchJob(id, data) { return this._request('PUT', `/api/batch/${id}`, data); }
  deleteBatchJob(id) { return this._request('DELETE', `/api/batch/${id}`); }

  // Processing - rerun
  rerunPipeline(id, opts = {}) { return this._request('POST', `/api/processing/${id}/rerun`, opts); }

  // Schema & Analytics
  getTemplateFields(templateId) { return this._request('GET', `/api/schemas/template/${templateId}/fields`); }
  getProjectExportMeta(progettoId, params = {}) {
    const qs = new URLSearchParams({ progettoId, ...params }).toString();
    return this._request('GET', `/api/documents/project-export-meta?${qs}`);
  }
  // Metadati export su scope ambito qualsiasi (dipartimento/progetto/fascicolo/tipologia/selezione)
  getExportMeta(params = {}) {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''));
    const qs = new URLSearchParams(clean).toString();
    return this._request('GET', `/api/documents/project-export-meta?${qs}`);
  }
  // Ambiti di lavoro salvati (redesign 4.0)
  getWorkspaceViews() { return this._request('GET', '/api/workspace-views'); }
  createWorkspaceView(data) { return this._request('POST', '/api/workspace-views', data); }
  deleteWorkspaceView(id) { return this._request('DELETE', `/api/workspace-views/${id}`); }
  getAnalytics(params) { 
    const qs = new URLSearchParams(params).toString(); 
    return this._request('GET', `/api/analytics/extracted-fields?${qs}`); 
  }
  async exportCsv(templateId, params = {}) {
    const qs = new URLSearchParams({ templateId, ...params }).toString();
    const url = `${this.baseUrl}/api/documents/export-csv?${qs}`;
    const headers = this._getHeaders();
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) throw new Error('Errore download CSV');
    const blob = await res.blob();
    return blob;
  }
  async exportCsvMulti(payload) {
    const url = `${this.baseUrl}/api/documents/export-csv-multi`;
    const headers = this._getHeaders();
    const res = await fetch(url, { method: 'POST', headers, body: JSON.stringify(payload) });
    if (!res.ok) throw new Error('Errore download CSV multi-template');
    return res.blob();
  }

  // Audit
  async exportAuditCsv(params = {}) {
    const qs = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}/api/audit/logs?${qs}`;
    const headers = this._getHeaders();
    const res = await fetch(url, { method: 'GET', headers });
    if (!res.ok) throw new Error('Errore download CSV');
    const blob = await res.blob();
    return blob;
  }
}

export const api = new ApiClient();
