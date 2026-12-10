import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, useEffect } from 'react';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { useBrandingStore, getUserTheme, setUserTheme } from '../stores/brandingStore.js';
import ForensicSettingsCard from '../components/ForensicSettingsCard.jsx';
import OllamaCard from '../components/settings/OllamaCard.jsx';
import {
  Settings as SettingsIcon, Cpu, Eye, CheckCircle, XCircle, Server,
  Users, Plus, Trash2, KeyRound, Edit3, Save, AlertTriangle, ToggleLeft, ToggleRight, Shield,
  RotateCcw, Download, Clock, Key, HardDrive, Cloud, RefreshCw, Bot, Sun, Moon, Monitor,
} from 'lucide-react';

const ROLES = ['USER', 'REVIEWER', 'ADMIN', 'AUDITOR'];
const ROLE_LABELS = { USER: 'Utente', REVIEWER: 'Revisore', ADMIN: 'Amministratore', AUDITOR: 'Auditor' };
const ROLE_COLORS = { USER: 'badge-blue', REVIEWER: 'badge-yellow', ADMIN: 'badge-red', AUDITOR: 'badge-secondary' };

/* ─── Toggle switch for provider/engine ─── */
function EnableToggle({ name, enabled, onToggle, disabled }) {
  return (
    <button
      onClick={() => onToggle(!enabled)}
      disabled={disabled}
      title={enabled ? 'Disabilita per questo tenant' : 'Abilita per questo tenant'}
      style={{
        background: 'none', border: 'none', cursor: disabled ? 'not-allowed' : 'pointer',
        color: enabled ? 'var(--accent-green)' : 'var(--text-tertiary)',
        opacity: disabled ? 0.5 : 1,
        display: 'flex', alignItems: 'center', gap: 4, fontSize: 'var(--font-size-xs)',
      }}>
      {enabled ? <ToggleRight size={22} /> : <ToggleLeft size={22} />}
      {enabled ? 'Abilitato' : 'Disabilitato'}
    </button>
  );
}

/* ─── Create/Edit user dialog ─── */
function UserDialog({ user, onClose, onSaved }) {
  const showToast = useUIStore(s => s.showToast);
  const [form, setForm] = useState({
    username: user?.username || '',
    displayName: user?.displayName || '',
    email: user?.email || '',
    role: user?.role || 'USER',
    password: '',
    canViewAllDocuments: user?.canViewAllDocuments || false,
    dipartimentoId: user?.dipartimentoId || '',
    progettoId: user?.progettoId || '',
  });

  const isNew = !user;
  const needsDept = ['USER', 'REVIEWER'].includes(form.role);

  const { data: dipartimenti = [] } = useQuery({
    queryKey: ['admin', 'dipartimenti'],
    queryFn: () => api.getDipartimenti(),
  });

  const { data: progetti = [] } = useQuery({
    queryKey: ['admin', 'progetti', form.dipartimentoId],
    queryFn: () => api.getProgetti(form.dipartimentoId),
    enabled: !!form.dipartimentoId,
  });

  const mutation = useMutation({
    mutationFn: () => isNew
      ? api.createAdminUser({
          username: form.username,
          displayName: form.displayName,
          email: form.email,
          role: form.role,
          password: form.password,
          canViewAllDocuments: form.canViewAllDocuments,
          dipartimentoId: form.dipartimentoId || null,
          progettoId: form.progettoId || null,
        })
      : api.updateAdminUser(user.id, {
          displayName: form.displayName,
          email: form.email,
          role: form.role,
          canViewAllDocuments: form.canViewAllDocuments,
          dipartimentoId: form.dipartimentoId || null,
          progettoId: form.progettoId || null,
        }),
    onSuccess: () => {
      showToast(isNew ? 'Utente creato' : 'Utente aggiornato', 'success');
      onSaved();
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const isSubmitDisabled = mutation.isPending
    || (isNew && (!form.username || !form.password))
    || (needsDept && (!form.dipartimentoId || (progetti.length > 0 && !form.progettoId)));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 480, width: '90%', maxHeight: '90vh', overflowY: 'auto' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-lg)' }}>{isNew ? 'Nuovo Utente' : 'Modifica Utente'}</h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
          {isNew && (
            <div>
              <label className="form-label">Username *</label>
              <input className="form-input" value={form.username} onChange={e => setForm({ ...form, username: e.target.value })} placeholder="es. mario.rossi" />
            </div>
          )}
          <div>
            <label className="form-label">Nome visualizzato</label>
            <input className="form-input" value={form.displayName} onChange={e => setForm({ ...form, displayName: e.target.value })} placeholder="es. Mario Rossi" />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input className="form-input" type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="mario.rossi@comune.it" />
          </div>
          <div>
            <label className="form-label">Ruolo</label>
            <select className="form-select" value={form.role}
              onChange={e => setForm({ ...form, role: e.target.value, dipartimentoId: e.target.value === 'ADMIN' ? '' : form.dipartimentoId, progettoId: e.target.value === 'ADMIN' ? '' : form.progettoId })}>
              {ROLES.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
            </select>
            {form.role === 'USER' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: 'var(--space-md)' }}>
                <input
                  type="checkbox"
                  id="canView-chk"
                  checked={form.canViewAllDocuments}
                  onChange={e => setForm({ ...form, canViewAllDocuments: e.target.checked })}
                  style={{ cursor: 'pointer', width: '16px', height: '16px' }}
                />
                <label htmlFor="canView-chk" style={{ fontSize: 'var(--font-size-sm)', cursor: 'pointer', margin: 0, color: 'var(--text-secondary)' }}>
                  Consenti visibilità globale (può vedere tutti i documenti)
                </label>
              </div>
            )}
          </div>

          {/* Dipartimento / Progetto — obbligatori per USER e REVIEWER */}
          {needsDept && (
            <>
              <div>
                <label className="form-label" style={{ color: 'var(--accent-yellow)' }}>
                  Dipartimento * <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', fontWeight: 400 }}>(obbligatorio per questo ruolo)</span>
                </label>
                <select className="form-select" value={form.dipartimentoId}
                  onChange={e => setForm({ ...form, dipartimentoId: e.target.value, progettoId: '' })}>
                  <option value="">— Seleziona Dipartimento —</option>
                  {dipartimenti.map(d => <option key={d.id} value={d.id}>{d.nome}</option>)}
                </select>
                {dipartimenti.length === 0 && (
                  <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--accent-red)' }}>
                    Nessun dipartimento disponibile. Creane uno prima dalla pagina Catalogo.
                  </span>
                )}
              </div>
              <div>
                <label className="form-label" style={{ color: form.dipartimentoId && progetti.length > 0 && !form.progettoId ? 'var(--accent-yellow)' : 'inherit' }}>
                  Progetto {progetti.length > 0 ? '*' : ''} <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', fontWeight: 400 }}>{progetti.length > 0 ? '(obbligatorio)' : '(nessun progetto disponibile)'}</span>
                </label>
                <select className="form-select" value={form.progettoId}
                  onChange={e => setForm({ ...form, progettoId: e.target.value })}
                  disabled={progetti.length === 0}>
                  <option value="">— {progetti.length > 0 ? 'Seleziona Progetto' : 'Nessun Progetto disponibile'} —</option>
                  {progetti.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </div>
            </>
          )}

          {isNew && (
            <div>
              <label className="form-label">Password *</label>
              <input className="form-input" type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Minimo 6 caratteri" />
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary"
            onClick={() => mutation.mutate()}
            disabled={isSubmitDisabled}>
            {mutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : <><Save size={14} /> Salva</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Reset password dialog ─── */
function ResetPasswordDialog({ userId, onClose }) {
  const showToast = useUIStore(s => s.showToast);
  const [password, setPassword] = useState('');
  const mutation = useMutation({
    mutationFn: () => api.resetAdminUserPassword(userId, password),
    onSuccess: () => { showToast('Password reimpostata', 'success'); onClose(); },
    onError: (err) => showToast(err.message, 'error'),
  });

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 'var(--space-xl)', maxWidth: 380, width: '90%' }} onClick={e => e.stopPropagation()}>
        <h3 style={{ marginBottom: 'var(--space-lg)' }}><KeyRound size={18} /> Reset Password</h3>
        <div>
          <label className="form-label">Nuova Password</label>
          <input className="form-input" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Minimo 6 caratteri" />
        </div>
        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end', marginTop: 'var(--space-lg)' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button className="btn btn-primary"
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || password.length < 6}>
            {mutation.isPending ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : 'Reimposta'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main ─── */
export default function SettingsPage() {
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const user = useAuthStore(s => s.user);
  const isAdmin = user?.role === 'ADMIN';

  // Tema chiaro/scuro: preferenza per-utente (browser). null = segue il default globale.
  const globalTheme = useBrandingStore(s => s.branding?.theme) || 'light';
  const [themePref, setThemePref] = useState(getUserTheme());
  const chooseTheme = (val) => { setThemePref(val); setUserTheme(val); };

  const [ollamaUrl, setOllamaUrl] = useState('');
  const [ollamaUrlDirty, setOllamaUrlDirty] = useState(false);
  const [rawTextLimit, setRawTextLimit] = useState(3000);
  const [rawTextLimitDirty, setRawTextLimitDirty] = useState(false);
  const [classificationLimit, setClassificationLimit] = useState(10000);
  const [classificationLimitDirty, setClassificationLimitDirty] = useState(false);
  const [templateLimit, setTemplateLimit] = useState(12000);
  const [templateLimitDirty, setTemplateLimitDirty] = useState(false);
  const [extractionLimit, setExtractionLimit] = useState(0);
  const [extractionLimitDirty, setExtractionLimitDirty] = useState(false);
  const [llmValidationMode, setLlmValidationMode] = useState('always');
  const [llmTemperature, setLlmTemperature] = useState(0.1);
  const [llmTemperatureDirty, setLlmTemperatureDirty] = useState(false);
  const [llmMaxTokens, setLlmMaxTokens] = useState(8192);
  const [llmMaxTokensDirty, setLlmMaxTokensDirty] = useState(false);
  const [helpCopilotProvider, setHelpCopilotProvider] = useState('ollama');
  const [helpCopilotModel, setHelpCopilotModel] = useState('');
  const [helpCopilotDirty, setHelpCopilotDirty] = useState(false);
  const [editUser, setEditUser] = useState(null);
  const [resetUserId, setResetUserId] = useState(null);
  const [showCreateUser, setShowCreateUser] = useState(false);
  const [showDeleted, setShowDeleted] = useState(false);
  
  const [showCreateApiKey, setShowCreateApiKey] = useState(false);
  const [newApiKeyData, setNewApiKeyData] = useState(null); // per mostrare la rawKey
  const [newApiKeyName, setNewApiKeyName] = useState('');
  const [storageTestResult, setStorageTestResult] = useState(null); // { ok, message }
  const [selectedBackend, setSelectedBackend] = useState(null); // valore locale prima del salvataggio
  const [azureDIModel, setAzureDIModel] = useState('prebuilt-read');
  const [azureDIModelDirty, setAzureDIModelDirty] = useState(false);
  // Model tiering: modello LLM per fase, scelto dal Catalogo Modelli (SuperAdmin).
  // Stato = model id per fase ('' = default). Il provider è quello della voce di catalogo.
  const [stepModels, setStepModels] = useState({ classification: '', template: '', extraction: '', validation: '' });
  const [stepModelsDirty, setStepModelsDirty] = useState(false);

  const { data: storageStatus, refetch: refetchStorage } = useQuery({
    queryKey: ['storage-status'],
    queryFn: () => api.getStorageStatus(),
    enabled: isAdmin,
  });

  const testStorageMutation = useMutation({
    mutationFn: () => api.testStorageConnection(),
    onSuccess: (data) => setStorageTestResult(data),
    onError: (err) => setStorageTestResult({ ok: false, message: err.message }),
  });

  const setBackendMutation = useMutation({
    mutationFn: (backend) => api.setStorageBackend(backend),
    onSuccess: (data) => {
      showToast(`Storage impostato su: ${data.storageBackend === 'blob' ? 'Azure Blob Storage' : 'Filesystem Locale'}`, 'success');
      refetchStorage();
      setSelectedBackend(null);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  // Inizializza il selettore locale quando arrivano i dati dallo storage status
  useEffect(() => {
    if (storageStatus?.storageBackend && selectedBackend === null) {
      setSelectedBackend(storageStatus.storageBackend);
    }
  }, [storageStatus?.storageBackend]);

  const { data: providers = [], isLoading: loadingProviders, refetch: refetchProviders } = useQuery({
    queryKey: ['providers'],
    queryFn: () => api.getProviders(),
  });

  const { data: engines = [], isLoading: loadingEngines, refetch: refetchEngines } = useQuery({
    queryKey: ['ocr-engines'],
    queryFn: () => api.getOCREngines(),
  });

  const { data: settings } = useQuery({
    queryKey: ['settings'],
    queryFn: () => api.getSettings(),
    enabled: isAdmin,
  });

  // #4: modelli Ollama installati (condivide la cache con la OllamaCard) per il dropdown del Copilot
  const { data: ollamaStatus } = useQuery({
    queryKey: ['ollama-status'], queryFn: () => api.getOllamaStatus(), enabled: isAdmin, staleTime: 8000,
  });
  const ollamaModels = ollamaStatus?.models || [];

  // Fase 5 (residui): policy documenti (RBAC own-uploads + retention Cestino)
  const [docPolicy, setDocPolicy] = useState({ userCanManageOwn: true, userCanDeleteOwn: true, trashRetentionDays: '' });
  const [docPolicyDirty, setDocPolicyDirty] = useState(false);
  useEffect(() => {
    if (settings?.documentsPolicy && !docPolicyDirty) {
      setDocPolicy({
        userCanManageOwn: settings.documentsPolicy.userCanManageOwn !== false,
        userCanDeleteOwn: settings.documentsPolicy.userCanDeleteOwn !== false,
        trashRetentionDays: settings.documentsPolicy.trashRetentionDays ?? '',
      });
    }
  }, [settings?.documentsPolicy]); // eslint-disable-line react-hooks/exhaustive-deps
  const updateDocPolicyMutation = useMutation({
    mutationFn: () => api.updateDocumentsPolicy({
      userCanManageOwn: docPolicy.userCanManageOwn,
      userCanDeleteOwn: docPolicy.userCanDeleteOwn,
      trashRetentionDays: docPolicy.trashRetentionDays === '' ? null : Number(docPolicy.trashRetentionDays),
    }),
    onSuccess: () => { setDocPolicyDirty(false); queryClient.invalidateQueries({ queryKey: ['settings'] }); showToast('Policy documenti aggiornata', 'success'); },
    onError: () => showToast('Errore nel salvataggio della policy', 'error'),
  });

  // Populate ollamaUrl from saved settings (avoids onSuccess which is removed in TanStack Query v5)
  useEffect(() => {
    if (settings?.ollamaBaseUrl && !ollamaUrlDirty) {
      setOllamaUrl(settings.ollamaBaseUrl);
    }
  }, [settings?.ollamaBaseUrl]);

  useEffect(() => {
    if (settings?.validationRawTextLimit !== undefined && !rawTextLimitDirty) {
      setRawTextLimit(settings.validationRawTextLimit);
    }
    if (settings?.classificationRawTextLimit !== undefined && !classificationLimitDirty) {
      setClassificationLimit(settings.classificationRawTextLimit);
    }
    if (settings?.templateRawTextLimit !== undefined && !templateLimitDirty) {
      setTemplateLimit(settings.templateRawTextLimit);
    }
    if (settings?.extractionRawTextLimit !== undefined && !extractionLimitDirty) {
      setExtractionLimit(settings.extractionRawTextLimit);
    }
    if (settings?.llmValidationMode !== undefined) {
      setLlmValidationMode(settings.llmValidationMode);
    }
    if (settings?.llmTemperature !== undefined && !llmTemperatureDirty) {
      setLlmTemperature(settings.llmTemperature);
    }
    if (settings?.llmMaxTokens !== undefined && !llmMaxTokensDirty) {
      setLlmMaxTokens(settings.llmMaxTokens);
    }
  }, [settings]);

  useEffect(() => {
    if (settings && !helpCopilotDirty) {
      setHelpCopilotProvider(settings.helpCopilotProvider || 'ollama');
      setHelpCopilotModel(settings.helpCopilotModel || '');
    }
  }, [settings?.helpCopilotProvider, settings?.helpCopilotModel]);

  useEffect(() => {
    if (settings?.azureDIModel && !azureDIModelDirty) {
      setAzureDIModel(settings.azureDIModel);
    }
  }, [settings?.azureDIModel]);

  useEffect(() => {
    if (settings?.stepModels && !stepModelsDirty) {
      const sm = settings.stepModels || {};
      setStepModels({
        classification: sm.classification?.model || '',
        template: sm.template?.model || '',
        extraction: sm.extraction?.model || '',
        validation: sm.validation?.model || '',
      });
    }
  }, [settings?.stepModels]);

  const { data: adminUsers = [], refetch: refetchUsers } = useQuery({
    queryKey: ['admin-users'],
    queryFn: () => api.getAdminUsers(),
    enabled: isAdmin,
  });

  const { data: apiKeys = [], refetch: refetchApiKeys } = useQuery({
    queryKey: ['api-keys'],
    queryFn: () => api.getApiKeys(),
    enabled: isAdmin,
  });

  const toggleProviderMutation = useMutation({
    mutationFn: ({ name, enabled }) => api.toggleProvider(name, enabled),
    onSuccess: () => { refetchProviders(); showToast('Provider aggiornato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleEngineMutation = useMutation({
    mutationFn: ({ engine, enabled }) => api.toggleOCREngine(engine, enabled),
    onSuccess: () => { refetchEngines(); showToast('Motore OCR aggiornato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const rawTextLimitMutation = useMutation({
    mutationFn: () => api.updateValidationRawTextLimit(Number(rawTextLimit)),
    onSuccess: () => { showToast('Limite testo salvato', 'success'); setRawTextLimitDirty(false); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const classificationLimitMutation = useMutation({
    mutationFn: () => api.updateClassificationRawTextLimit(Number(classificationLimit)),
    onSuccess: () => { showToast('Limite testo salvato', 'success'); setClassificationLimitDirty(false); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const templateLimitMutation = useMutation({
    mutationFn: () => api.updateTemplateRawTextLimit(Number(templateLimit)),
    onSuccess: () => { showToast('Limite testo salvato', 'success'); setTemplateLimitDirty(false); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const extractionLimitMutation = useMutation({
    mutationFn: () => api.updateExtractionRawTextLimit(Number(extractionLimit)),
    onSuccess: () => { showToast('Limite estrazione salvato', 'success'); setExtractionLimitDirty(false); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const llmValidationModeMutation = useMutation({
    mutationFn: (mode) => api.updateLlmValidationMode(mode),
    onSuccess: () => { showToast('Modalità validazione salvata', 'success'); queryClient.invalidateQueries({ queryKey: ['settings'] }); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const llmTemperatureMutation = useMutation({
    mutationFn: () => api.updateLlmTemperature(Number(llmTemperature)),
    onSuccess: () => { showToast('Temperatura salvata', 'success'); setLlmTemperatureDirty(false); },
    onError: (err) => showToast(err.message, 'error')
  });

  const llmMaxTokensMutation = useMutation({
    mutationFn: () => api.updateLlmMaxTokens(Number(llmMaxTokens)),
    onSuccess: () => { showToast('Max Token salvato', 'success'); setLlmMaxTokensDirty(false); },
    onError: (err) => showToast(err.message, 'error')
  });

  const helpCopilotMutation = useMutation({
    mutationFn: () => api.updateSettings({
      helpCopilotProvider,
      helpCopilotModel: helpCopilotModel.trim() || '',
    }),
    onSuccess: () => {
      showToast('Configurazione copilot salvata', 'success');
      setHelpCopilotDirty(false);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const ollamaUrlMutation = useMutation({
    mutationFn: () => api.updateOllamaUrl(ollamaUrl),
    onSuccess: () => {
      showToast('URL Ollama salvato', 'success');
      setOllamaUrlDirty(false);
      refetchProviders();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const azureDIModelMutation = useMutation({
    mutationFn: () => api.updateAzureDIModel(azureDIModel),
    onSuccess: () => {
      showToast('Modello Azure DI salvato', 'success');
      setAzureDIModelDirty(false);
      refetchEngines();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const stepModelsMutation = useMutation({
    // Invia il model id per fase ('' → rimuove l'override). Il backend prende il provider
    // dalla voce di catalogo corrispondente.
    mutationFn: () => api.updateStepModels({
      classification: { model: stepModels.classification || '' },
      template: { model: stepModels.template || '' },
      extraction: { model: stepModels.extraction || '' },
      validation: { model: stepModels.validation || '' },
    }),
    onSuccess: () => {
      showToast('Modelli per fase salvati', 'success');
      setStepModelsDirty(false);
      queryClient.invalidateQueries({ queryKey: ['settings'] });
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteUserMutation = useMutation({
    mutationFn: (id) => api.deleteAdminUser(id),
    onSuccess: () => { refetchUsers(); showToast('Utente eliminato (soft delete)', 'info'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const restoreUserMutation = useMutation({
    mutationFn: (id) => api.restoreAdminUser(id),
    onSuccess: () => { refetchUsers(); showToast('Utente ripristinato', 'success'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const forceExpireMutation = useMutation({
    mutationFn: (id) => api.forceExpireAdminUserPassword(id),
    onSuccess: () => showToast('Password scaduta — l\'utente dovrà reimpostarla al prossimo login', 'info'),
    onError: (err) => showToast(err.message, 'error'),
  });

  function handleExportUserData(u) {
    api.exportUserData(u.id)
      .then(data => {
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const href = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = `gdpr-export-${u.username}-${Date.now()}.json`;
        a.click();
        URL.revokeObjectURL(href);
        showToast('Export GDPR scaricato', 'success');
      })
      .catch(err => showToast(err.message, 'error'));
  }

  const createApiKeyMutation = useMutation({
    mutationFn: (data) => api.createApiKey(data),
    onSuccess: (data) => {
      refetchApiKeys();
      setNewApiKeyData(data);
      setShowCreateApiKey(false);
      setNewApiKeyName('');
      showToast('API Key generata', 'success');
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const revokeApiKeyMutation = useMutation({
    mutationFn: (id) => api.revokeApiKey(id),
    onSuccess: () => { refetchApiKeys(); showToast('API Key revocata', 'info'); },
    onError: (err) => showToast(err.message, 'error'),
  });

  const [activeTab, setActiveTab] = useState('generale'); // #3: Impostazioni a tab

  return (
    <div>
      <div className="page-header">
        <h1>Impostazioni</h1>
        <p>Configura provider LLM, motori OCR e parametri del sistema</p>
      </div>

      {/* Barra tab superiore (#3) */}
      <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid var(--border-primary)', marginBottom: 'var(--space-xl)', flexWrap: 'wrap' }}>
        {[
          { key: 'generale', label: 'Generale' },
          { key: 'llm', label: 'LLM Providers' },
          { key: 'ocr', label: 'OCR Providers' },
          { key: 'forense', label: 'Analisi Forense' },
          { key: 'security', label: 'Security' },
        ].map(t => (
          <button key={t.key} onClick={() => setActiveTab(t.key)}
            style={{
              padding: '8px 16px', background: 'none', border: 'none', cursor: 'pointer',
              fontSize: 'var(--font-size-sm)', fontWeight: activeTab === t.key ? 700 : 500,
              color: activeTab === t.key ? 'var(--accent-purple)' : 'var(--text-secondary)',
              borderBottom: activeTab === t.key ? '2px solid var(--accent-purple)' : '2px solid transparent',
            }}>
            {t.label}
          </button>
        ))}
      </div>

      {activeTab === 'forense' && (<>
      {/* Analisi Forense — config tenant (opt-in) */}
      <ForensicSettingsCard />

      </>)}

      {activeTab === 'security' && (<>
      {/* Documenti — policy RBAC own-uploads + retention Cestino (Fase 5) */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
        <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Shield size={20} style={{ color: 'var(--accent-purple)' }} /> Documenti — permessi e Cestino
        </h3>
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)' }}>
          Regola cosa un utente <strong>USER</strong> può fare sui documenti che ha caricato lui, e dopo quanti giorni i documenti nel Cestino vengono eliminati automaticamente.
        </p>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: 'pointer', marginBottom: 'var(--space-md)' }}>
          <input type="checkbox" checked={docPolicy.userCanManageOwn} style={{ marginTop: 3 }}
            onChange={e => { setDocPolicy(p => ({ ...p, userCanManageOwn: e.target.checked })); setDocPolicyDirty(true); }} />
          <span style={{ fontSize: 'var(--font-size-sm)' }}>
            L'<strong>USER</strong> può <strong>gestire i propri documenti</strong> (approva/rifiuta/invia in revisione/riapri, interrompi, assegna a catalogo)
          </span>
        </label>

        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 10, cursor: docPolicy.userCanManageOwn ? 'pointer' : 'not-allowed', marginBottom: 'var(--space-md)', opacity: docPolicy.userCanManageOwn ? 1 : 0.5 }}>
          <input type="checkbox" checked={docPolicy.userCanDeleteOwn} disabled={!docPolicy.userCanManageOwn} style={{ marginTop: 3 }}
            onChange={e => { setDocPolicy(p => ({ ...p, userCanDeleteOwn: e.target.checked })); setDocPolicyDirty(true); }} />
          <span style={{ fontSize: 'var(--font-size-sm)' }}>
            L'<strong>USER</strong> può <strong>eliminare</strong> i propri documenti (soft-delete → Cestino). L'eliminazione definitiva resta all'ADMIN.
          </span>
        </label>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 'var(--space-md)', flexWrap: 'wrap' }}>
          <Clock size={16} style={{ color: 'var(--accent-purple)' }} />
          <span style={{ fontSize: 'var(--font-size-sm)' }}>Svuotamento automatico del Cestino dopo</span>
          <input type="number" min="0" className="form-input" style={{ width: 90 }}
            value={docPolicy.trashRetentionDays} placeholder="90"
            onChange={e => { setDocPolicy(p => ({ ...p, trashRetentionDays: e.target.value })); setDocPolicyDirty(true); }} />
          <span style={{ fontSize: 'var(--font-size-sm)' }}>giorni <span style={{ color: 'var(--text-tertiary)' }}>(vuoto = default di sistema · 0 = mai)</span></span>
        </div>

        <button className="btn btn-primary btn-sm" disabled={!docPolicyDirty || updateDocPolicyMutation.isPending}
          onClick={() => updateDocPolicyMutation.mutate()} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Save size={14} /> Salva policy documenti
        </button>
      </div>

      </>)}

      {activeTab === 'generale' && (<>
      {/* Aspetto / Tema — preferenza per-utente (salvata nel browser) */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
        <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Sun size={20} style={{ color: 'var(--accent-purple)' }} /> Aspetto
        </h3>
        <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)' }}>
          Scegli il tema dell'interfaccia. La preferenza vale per questo dispositivo; «Predefinito» segue
          il tema impostato dall'amministratore.
        </p>
        <div style={{ display: 'flex', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
          {[
            { val: 'light', label: 'Chiaro', icon: Sun },
            { val: 'dark', label: 'Scuro', icon: Moon },
            { val: null, label: `Predefinito (${globalTheme === 'dark' ? 'Scuro' : 'Chiaro'})`, icon: Monitor },
          ].map(opt => {
            const active = (themePref || null) === (opt.val || null);
            const Icon = opt.icon;
            return (
              <button
                key={opt.label}
                className={active ? 'btn btn-primary btn-sm' : 'btn btn-secondary btn-sm'}
                onClick={() => chooseTheme(opt.val)}
              >
                <Icon size={15} style={{ marginRight: 6 }} /> {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      </>)}

      {activeTab === 'llm' && (<>
      {/* LLM Providers */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Cpu size={20} style={{ color: 'var(--accent-purple)' }} /> Provider LLM
        </h3>

        {loadingProviders ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 'var(--space-md)' }}>
            {/* Dedup providers by name (avoid Ollama showing twice) */}
            {providers.filter((p, idx, arr) => arr.findIndex(x => x.name === p.name) === idx).map((p, i) => (
              <div key={i} className="glass-card" style={{ padding: 'var(--space-lg)', opacity: p.enabled === false ? 0.5 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
                  <h4 style={{ fontWeight: 700 }}>{p.name}</h4>
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
                    {p.status?.ok
                      ? <span className="badge badge-green"><CheckCircle size={12} /> Online</span>
                      : <span className="badge badge-red"><XCircle size={12} /> Offline</span>}
                    {isAdmin && (
                      <EnableToggle
                        name={p.name}
                        enabled={p.enabled !== false}
                        onToggle={(en) => toggleProviderMutation.mutate({ name: p.name, enabled: en })}
                        disabled={toggleProviderMutation.isPending}
                      />
                    )}
                  </div>
                </div>

                <div style={{ display: 'grid', gap: 'var(--space-sm)', fontSize: 'var(--font-size-sm)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Modello</span>
                    <span>{p.model || '—'}</span>
                  </div>
                  {p.via && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Via</span>
                      <span>{p.via}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Locale</span>
                    <span>{p.isLocal ? 'Sì' : 'Cloud'}</span>
                  </div>
                  {p.pricing && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Costo</span>
                      <span>{p.pricing.inputPer1M === 0 ? 'Gratuito' : `$${p.pricing.inputPer1M}/$${p.pricing.outputPer1M} per 1M`}</span>
                    </div>
                  )}
                  {p.status?.ok && p.status?.latencyMs != null && (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--text-tertiary)' }}>Latenza</span>
                      <span>{p.status.latencyMs}ms</span>
                    </div>
                  )}
                </div>

                {p.status && !p.status.ok && (
                  <div style={{ marginTop: 'var(--space-sm)', padding: 'var(--space-sm)', background: 'rgba(196,49,75, 0.08)', borderRadius: 'var(--radius-sm)', fontSize: 'var(--font-size-xs)', color: 'var(--accent-red)' }}>
                    {p.status.message}
                  </div>
                )}

                {/* Inline URL config + gestione modelli — solo Ollama, admin */}
                {p.isLocal && isAdmin && (<>
                  <div style={{ marginTop: 'var(--space-md)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-secondary)' }}>
                    <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>
                      URL connessione
                    </label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        className="form-input"
                        style={{ flex: 1, fontSize: 'var(--font-size-xs)', padding: '5px 8px' }}
                        value={ollamaUrl}
                        onChange={e => { setOllamaUrl(e.target.value); setOllamaUrlDirty(true); }}
                        placeholder="http://localhost:11434"
                      />
                      <button
                        className="btn btn-primary"
                        style={{ padding: '5px 10px', minWidth: 'auto' }}
                        title="Salva URL"
                        onClick={() => ollamaUrlMutation.mutate()}
                        disabled={!ollamaUrlDirty || ollamaUrlMutation.isPending}>
                        {ollamaUrlMutation.isPending
                          ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                          : <Save size={13} />}
                      </button>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 3, display: 'block' }}>
                      localhost:11434 (locale) · ollama:11434 (Docker interno) · host.docker.internal:11434 (Ollama su host)
                    </span>
                  </div>
                  <OllamaCard />
                </>)}
              </div>
            ))}
          </div>
        )}

        {/* ── Copilot Guida — provider config ── */}
        {isAdmin && (
          <div style={{ marginTop: 'var(--space-xl)', paddingTop: 'var(--space-lg)', borderTop: '1px solid var(--border-secondary)' }}>
            <h4 style={{ marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6, fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
              <Bot size={15} style={{ color: 'var(--accent-cyan)' }} />
              Copilot Guida
            </h4>
            <p style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)', lineHeight: 1.5 }}>
              Provider LLM utilizzato dal widget di aiuto in-app.
              Usa <strong>Ollama</strong> per rispondere senza consumare token cloud.
            </p>

            <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              {/* Provider selector */}
              <div style={{ flex: '0 0 170px' }}>
                <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>
                  Provider
                </label>
                <select
                  className="form-input"
                  style={{ width: '100%', fontSize: 'var(--font-size-xs)', padding: '5px 8px' }}
                  value={helpCopilotProvider}
                  onChange={e => { setHelpCopilotProvider(e.target.value); setHelpCopilotDirty(true); }}
                >
                  {[
                    { key: 'ollama',  label: 'Ollama (locale)',    nameHint: 'Ollama (Local)' },
                    { key: 'claude',  label: 'Anthropic Claude',   nameHint: 'Anthropic Claude' },
                    { key: 'openai',  label: 'OpenAI',             nameHint: 'OpenAI' },
                  ].map(({ key, label, nameHint }) => {
                    const pInfo = providers.find(p => p.name === nameHint);
                    const online = pInfo?.status?.ok;
                    return (
                      <option key={key} value={key}>
                        {label}{online === true ? ' ✓' : online === false ? ' ✗' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Model name (optional) */}
              <div style={{ flex: '1 1 200px' }}>
                <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>
                  Modello{' '}
                  <span style={{ fontStyle: 'italic' }}>(opzionale — lascia vuoto per il default)</span>
                </label>
                {helpCopilotProvider === 'ollama' ? (
                  <select
                    className="form-input"
                    style={{ width: '100%', fontSize: 'var(--font-size-xs)', padding: '5px 8px' }}
                    value={helpCopilotModel}
                    onChange={e => { setHelpCopilotModel(e.target.value); setHelpCopilotDirty(true); }}
                  >
                    <option value="">Default</option>
                    {helpCopilotModel && !ollamaModels.some(m => m.name === helpCopilotModel) && (
                      <option value={helpCopilotModel}>{helpCopilotModel} (non installato)</option>
                    )}
                    {ollamaModels.map(m => <option key={m.name} value={m.name}>{m.name}</option>)}
                  </select>
                ) : (
                  <input
                    className="form-input"
                    style={{ width: '100%', fontSize: 'var(--font-size-xs)', padding: '5px 8px' }}
                    value={helpCopilotModel}
                    onChange={e => { setHelpCopilotModel(e.target.value); setHelpCopilotDirty(true); }}
                    placeholder={
                      helpCopilotProvider === 'claude'  ? 'claude-sonnet-4-6' :
                      helpCopilotProvider === 'openai'  ? 'gpt-4o-mini' : ''
                    }
                  />
                )}
              </div>

              {/* Save button */}
              <button
                className="btn btn-primary"
                style={{ padding: '5px 14px', minWidth: 'auto', flexShrink: 0 }}
                onClick={() => helpCopilotMutation.mutate()}
                disabled={!helpCopilotDirty || helpCopilotMutation.isPending}
              >
                {helpCopilotMutation.isPending
                  ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                  : <><Save size={13} style={{ marginRight: 4 }} />Salva</>}
              </button>
            </div>

            {/* Current config recap */}
            <p style={{ marginTop: 8, fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              Attuale: <strong>{helpCopilotProvider}</strong>
              {helpCopilotModel ? ` — modello: ${helpCopilotModel}` : ' (modello default)'}
            </p>
          </div>
        )}
      </div>

      </>)}

      {activeTab === 'ocr' && (<>
      {/* OCR Engines */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Eye size={20} style={{ color: 'var(--accent-cyan)' }} /> Motori OCR
        </h3>

        {loadingEngines ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 'var(--space-md)' }}>
            {engines.map((e, i) => (
              <div key={i} className="glass-card" style={{ padding: 'var(--space-lg)', opacity: e.enabled === false ? 0.5 : 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
                  <h4 style={{ fontWeight: 700 }}>{e.label}</h4>
                  <div style={{ display: 'flex', gap: 'var(--space-sm)', alignItems: 'center' }}>
                    {e.status?.ok
                      ? <span className="badge badge-green"><CheckCircle size={12} /> Pronto</span>
                      : <span className="badge badge-red"><XCircle size={12} /> N/D</span>}
                    {isAdmin && (
                      <EnableToggle
                        name={e.engine || e.label}
                        enabled={e.enabled !== false}
                        onToggle={(en) => toggleEngineMutation.mutate({ engine: e.engine || e.label, enabled: en })}
                        disabled={toggleEngineMutation.isPending}
                      />
                    )}
                  </div>
                </div>
                <div style={{ display: 'grid', gap: 'var(--space-sm)', fontSize: 'var(--font-size-sm)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Locale</span>
                    <span>{e.isLocal ? 'Sì' : 'Cloud'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Tabelle</span>
                    <span>{e.supportsTables ? 'Sì' : 'No'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Handwriting</span>
                    <span>{e.supportsHandwriting ? 'Sì' : 'No'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--text-tertiary)' }}>Costo</span>
                    <span>{e.cost === 'free' ? 'Gratuito' : 'Pay-per-use'}</span>
                  </div>
                </div>

                {/* Azure DI model selector — only for azure_di engine, admin only */}
                {e.engine === 'azure_di' && isAdmin && (
                  <div style={{ marginTop: 'var(--space-md)', paddingTop: 'var(--space-md)', borderTop: '1px solid var(--border-secondary)' }}>
                    <label style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', display: 'block', marginBottom: 4 }}>
                      Modello Azure DI
                    </label>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <select
                        className="form-select"
                        style={{ flex: 1, fontSize: 'var(--font-size-xs)', padding: '5px 8px', color: 'var(--text-primary)' }}
                        value={azureDIModel}
                        onChange={ev => { setAzureDIModel(ev.target.value); setAzureDIModelDirty(true); }}
                      >
                        <option value="prebuilt-read">prebuilt-read (Solo testo — economico)</option>
                        <option value="prebuilt-layout">prebuilt-layout (Testo + Tabelle + Layout)</option>
                        <option value="prebuilt-invoice">prebuilt-invoice (Fatture)</option>
                        <option value="prebuilt-receipt">prebuilt-receipt (Ricevute)</option>
                        <option value="prebuilt-idDocument">prebuilt-idDocument (Documenti identità)</option>
                      </select>
                      <button
                        className="btn btn-primary"
                        style={{ padding: '5px 10px', minWidth: 'auto' }}
                        title="Salva modello"
                        onClick={() => azureDIModelMutation.mutate()}
                        disabled={!azureDIModelDirty || azureDIModelMutation.isPending}>
                        {azureDIModelMutation.isPending
                          ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} />
                          : <Save size={13} />}
                      </button>
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 3, display: 'block' }}>
                      prebuilt-read: solo OCR testo · prebuilt-layout: estrae anche tabelle e struttura visiva (consigliato per documenti complessi)
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      </>)}

      {activeTab === 'generale' && (<>
      {/* Storage Upload (ADMIN only) */}
      {isAdmin && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <HardDrive size={20} style={{ color: 'var(--accent-purple)' }} /> Storage Documenti
          </h3>

          {!storageStatus ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 'var(--space-xl)' }}><div className="spinner" /></div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-lg)' }}>

              {/* ── Selettore backend ── */}
              <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
                <h4 style={{ fontWeight: 600, marginBottom: 'var(--space-md)', fontSize: 'var(--font-size-sm)' }}>
                  Backend di archiviazione
                </h4>

                {/* Opzione: Locale */}
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-sm)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: selectedBackend === 'local' ? 'rgba(0,128,85,0.08)' : 'rgba(255,255,255,0.03)', border: `1px solid ${selectedBackend === 'local' ? 'rgba(0,128,85,0.3)' : 'var(--border-secondary)'}`, cursor: 'pointer', marginBottom: 'var(--space-sm)' }}>
                  <input type="radio" name="storageBackend" value="local"
                    checked={selectedBackend === 'local'}
                    onChange={() => setSelectedBackend('local')}
                    style={{ marginTop: 2, accentColor: 'var(--accent-green)' }} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
                      <HardDrive size={14} style={{ color: 'var(--accent-green)' }} /> Filesystem Locale
                    </div>
                    <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 2 }}>
                      File salvati nel volume Docker <code>{storageStatus.uploadDir}</code>
                    </div>
                  </div>
                </label>

                {/* Opzione: Azure Blob */}
                <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-sm)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', background: selectedBackend === 'blob' ? 'rgba(0,102,204,0.08)' : 'rgba(255,255,255,0.03)', border: `1px solid ${selectedBackend === 'blob' ? 'rgba(0,102,204,0.3)' : 'var(--border-secondary)'}`, cursor: storageStatus.azureAvailable ? 'pointer' : 'not-allowed', opacity: storageStatus.azureAvailable ? 1 : 0.45, marginBottom: 'var(--space-md)' }}>
                  <input type="radio" name="storageBackend" value="blob"
                    checked={selectedBackend === 'blob'}
                    onChange={() => storageStatus.azureAvailable && setSelectedBackend('blob')}
                    disabled={!storageStatus.azureAvailable}
                    style={{ marginTop: 2, accentColor: 'var(--accent-cyan)' }} />
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
                      <Cloud size={14} style={{ color: 'var(--accent-cyan)' }} /> Azure Blob Storage
                      {storageStatus.azureAvailable
                        ? <span className="badge badge-green" style={{ fontSize: '0.72rem' }}><CheckCircle size={9} /> Disponibile</span>
                        : <span className="badge badge-red" style={{ fontSize: '0.72rem' }}><XCircle size={9} /> Non configurato</span>}
                    </div>
                    {storageStatus.azureAvailable ? (
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 2 }}>
                        Container: <code>{storageStatus.containerName}</code> · Cartella: <code>input/</code>
                      </div>
                    ) : (
                      <div style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 2 }}>
                        Imposta <code>AZURE_STORAGE_CONNECTION_STRING</code> nel <code>.env</code>
                      </div>
                    )}
                  </div>
                </label>

                {/* Bottone Salva */}
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginBottom: 'var(--space-sm)' }}
                  onClick={() => setBackendMutation.mutate(selectedBackend)}
                  disabled={
                    setBackendMutation.isPending ||
                    selectedBackend === storageStatus.storageBackend ||
                    (selectedBackend === 'blob' && !storageStatus.azureAvailable)
                  }>
                  {setBackendMutation.isPending
                    ? <><div className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> Salvataggio...</>
                    : <><Save size={13} /> Salva configurazione</>}
                </button>

                {/* Test connessione blob */}
                {storageStatus.azureAvailable && (
                  <>
                    <button
                      className="btn btn-secondary"
                      style={{ width: '100%', fontSize: 'var(--font-size-xs)' }}
                      onClick={() => { setStorageTestResult(null); testStorageMutation.mutate(); }}
                      disabled={testStorageMutation.isPending}>
                      {testStorageMutation.isPending
                        ? <><div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> Test...</>
                        : <><RefreshCw size={13} /> Testa connessione Azure</>}
                    </button>
                    {storageTestResult && (
                      <div style={{ marginTop: 'var(--space-sm)', padding: 'var(--space-sm)', borderRadius: 'var(--radius-sm)', background: storageTestResult.ok ? 'rgba(0,128,85,0.1)' : 'rgba(196,49,75,0.1)', fontSize: 'var(--font-size-xs)', color: storageTestResult.ok ? 'var(--accent-green)' : 'var(--accent-red)', display: 'flex', alignItems: 'flex-start', gap: 6 }}>
                        {storageTestResult.ok ? <CheckCircle size={13} style={{ flexShrink: 0, marginTop: 1 }} /> : <XCircle size={13} style={{ flexShrink: 0, marginTop: 1 }} />}
                        {storageTestResult.message}
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* ── Info comportamento batch + struttura cartelle ── */}
              <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
                <h4 style={{ fontWeight: 600, marginBottom: 'var(--space-md)', fontSize: 'var(--font-size-sm)' }}>
                  Comportamento per il Batch
                </h4>
                <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>

                  {/* Locale */}
                  <div style={{ padding: 'var(--space-sm)', background: 'rgba(0,128,85,0.06)', borderRadius: 'var(--radius-sm)', borderLeft: '3px solid var(--accent-green)' }}>
                    <div style={{ fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <HardDrive size={12} style={{ color: 'var(--accent-green)' }} /> Filesystem Locale
                    </div>
                    <div style={{ color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                      <strong>Input:</strong> cartella <code>/app/watch</code> (o configurata nel batch)<br />
                      <strong>Output:</strong> cartella specificata nel batch job<br />
                      File elaborati → <code>.processed/</code><br />
                      File falliti → <code>.failed/</code>
                    </div>
                  </div>

                  {/* Azure Blob */}
                  <div style={{ padding: 'var(--space-sm)', background: 'rgba(0,102,204,0.06)', borderRadius: 'var(--radius-sm)', borderLeft: `3px solid ${storageStatus.azureAvailable ? 'var(--accent-cyan)' : 'var(--border-secondary)'}`, opacity: storageStatus.azureAvailable ? 1 : 0.5 }}>
                    <div style={{ fontWeight: 600, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 6 }}>
                      <Cloud size={12} style={{ color: 'var(--accent-cyan)' }} /> Azure Blob Storage
                    </div>
                    <div style={{ color: 'var(--text-tertiary)', lineHeight: 1.5 }}>
                      <strong>Input:</strong> prefisso <code>input/</code> nel container<br />
                      <strong>Output OK:</strong> <code>output/export_OK/</code><br />
                      <strong>Output KO:</strong> <code>output/export_KO/</code><br />
                      Polling automatico ogni 10 secondi<br />
                      File eliminati da <code>input/</code> dopo download
                    </div>
                  </div>

                  <div style={{ padding: 'var(--space-sm)', background: 'rgba(0,102,204,0.06)', borderRadius: 'var(--radius-sm)', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
                    Per creare un batch su Azure Blob: vai in <strong>Elaborazione Batch → Nuovo Batch</strong> e seleziona <em>Azure Blob Storage</em> come sorgente. Il prefisso <code>input/</code> è precompilato automaticamente.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      </>)}

      {activeTab === 'security' && (<>
      {/* User Management (ADMIN only) */}
      {isAdmin && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Users size={20} style={{ color: 'var(--accent-purple)' }} /> Gestione Utenti
            </h3>
            <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
              <button
                className={`btn btn-sm ${showDeleted ? 'btn-secondary' : 'btn-ghost'}`}
                onClick={() => setShowDeleted(d => !d)}
                title="Mostra/nascondi utenti eliminati"
                id="settings-toggle-deleted-btn"
              >
                <Trash2 size={14} /> {showDeleted ? 'Nascondi eliminati' : 'Mostra eliminati'}
              </button>
              <button className="btn btn-primary" onClick={() => setShowCreateUser(true)} id="settings-create-user-btn">
                <Plus size={16} /> Nuovo Utente
              </button>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-sm)' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-secondary)' }}>
                  {['Username', 'Nome', 'Ruolo', 'Dipartimento / Progetto', 'Ultimo accesso', 'Docs', ''].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: 'var(--font-size-xs)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {adminUsers.filter(u => showDeleted ? true : !u.deletedAt).map(u => (
                  <tr key={u.id} style={{
                    borderBottom: '1px solid var(--border-secondary)',
                    opacity: u.deletedAt ? 0.65 : 1,
                    background: u.deletedAt ? 'rgba(196,49,75,0.04)' : undefined,
                  }}>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{u.username}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 500 }}>{u.displayName}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className={`badge ${ROLE_COLORS[u.role]}`}>{ROLE_LABELS[u.role]}</span>
                        {u.role === 'USER' && u.canViewAllDocuments && (
                          <span title="Visibilità Globale" style={{ color: 'var(--accent-purple)', display: 'flex', alignItems: 'center' }}>
                            <Eye size={14} />
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-xs)' }}>
                      {u.dipartimento ? (
                        <div>
                          <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{u.dipartimento.nome}</span>
                          {u.progetto && <div style={{ color: 'var(--text-tertiary)' }}>{u.progetto.nome}</div>}
                        </div>
                      ) : (
                        u.role === 'ADMIN'
                          ? <span style={{ color: 'var(--text-tertiary)' }}>—</span>
                          : <span style={{ color: 'var(--accent-red)', fontWeight: 600 }}>Non assegnato</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)' }}>
                      {u.lastLogin ? new Date(u.lastLogin).toLocaleDateString('it-IT') : 'Mai'}
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)' }}>{u._count?.uploadedDocs || 0}</td>
                    <td style={{ padding: '10px 12px' }}>
                      {u.deletedAt ? (
                        // Utente eliminato: mostra solo ripristino
                        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                          <span style={{ fontSize: '0.78rem', color: 'var(--accent-red)', fontWeight: 600 }}>ELIMINATO</span>
                          <button className="btn btn-sm btn-secondary" title="Ripristina utente"
                            style={{ color: 'var(--accent-green)' }}
                            onClick={() => restoreUserMutation.mutate(u.id)}
                            id={`settings-restore-user-${u.id}`}>
                            <RotateCcw size={12} />
                          </button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-sm btn-secondary" title="Modifica"
                            onClick={() => setEditUser(u)}
                            id={`settings-edit-user-${u.id}`}>
                            <Edit3 size={12} />
                          </button>
                          <button className="btn btn-sm btn-secondary" title="Reset Password"
                            onClick={() => setResetUserId(u.id)}
                            id={`settings-reset-pwd-${u.id}`}>
                            <KeyRound size={12} />
                          </button>
                          <button className="btn btn-sm btn-secondary" title="Forza scadenza password"
                            style={{ color: 'var(--accent-yellow)' }}
                            onClick={() => { if (window.confirm(`Forzare la scadenza della password di ${u.username}?`)) forceExpireMutation.mutate(u.id); }}
                            id={`settings-expire-pwd-${u.id}`}>
                            <Clock size={12} />
                          </button>
                          <button className="btn btn-sm btn-secondary" title="Export GDPR (scarica dati utente)"
                            style={{ color: 'var(--accent-cyan)' }}
                            onClick={() => handleExportUserData(u)}
                            id={`settings-gdpr-export-${u.id}`}>
                            <Download size={12} />
                          </button>
                          {u.id !== user?.id && (
                            <button className="btn btn-sm btn-secondary" title="Elimina (soft delete)"
                              style={{ color: 'var(--accent-red)' }}
                              onClick={() => { if (window.confirm(`Eliminare ${u.username}? (Potrà essere ripristinato)`)) deleteUserMutation.mutate(u.id); }}
                              id={`settings-delete-user-${u.id}`}>
                              <Trash2 size={12} />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {adminUsers.filter(u => showDeleted ? true : !u.deletedAt).length === 0 && (
              <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>Nessun utente trovato</p>
            )}
          </div>

          {/* Info soft-delete */}
          <div style={{ marginTop: 'var(--space-md)', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <Shield size={12} />
            L'eliminazione è reversibile (soft delete). I dati vengono conservati per {' '}
            <strong>{import.meta.env.VITE_RETENTION_DAYS || 90} giorni</strong>{' '}
            prima della rimozione definitiva.
          </div>
        </div>
      )}

      </>)}

      {activeTab === 'security' && (<>
      {/* API Keys & Service Accounts (ADMIN only) */}
      {isAdmin && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)' }}>
            <h3 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Key size={20} style={{ color: 'var(--accent-cyan)' }} /> API Keys & Service Accounts
            </h3>
            <button className="btn btn-primary" onClick={() => setShowCreateApiKey(true)}>
              <Plus size={16} /> Nuova API Key
            </button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 'var(--font-size-sm)' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-secondary)' }}>
                  {['Nome', 'Service Account', 'Stato', 'Creato', 'Scadenza', 'Ultimo utilizzo', ''].map(h => (
                    <th key={h} style={{ padding: '8px 12px', textAlign: 'left', color: 'var(--text-tertiary)', fontWeight: 600, fontSize: 'var(--font-size-xs)', textTransform: 'uppercase' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {apiKeys.map(k => (
                  <tr key={k.id} style={{ borderBottom: '1px solid var(--border-secondary)', opacity: k.isActive ? 1 : 0.6 }}>
                    <td style={{ padding: '10px 12px', fontWeight: 500 }}>{k.name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: 'var(--text-secondary)' }}>{k.user?.username}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span className={`badge ${k.isActive ? 'badge-green' : 'badge-red'}`}>{k.isActive ? 'Attiva' : 'Revocata'}</span>
                    </td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)' }}>{new Date(k.createdAt).toLocaleDateString('it-IT')}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)' }}>{k.expiresAt ? new Date(k.expiresAt).toLocaleDateString('it-IT') : 'Mai'}</td>
                    <td style={{ padding: '10px 12px', color: 'var(--text-tertiary)' }}>{k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString('it-IT') : 'Mai usata'}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                      {k.isActive && (
                        <button className="btn btn-sm btn-secondary" title="Revoca"
                          style={{ color: 'var(--accent-red)' }}
                          onClick={() => { if (window.confirm(`Revocare la chiave "${k.name}"?`)) revokeApiKeyMutation.mutate(k.id); }}>
                          Revoca
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {apiKeys.length === 0 && (
              <p style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 'var(--space-xl)' }}>Nessuna API Key presente</p>
            )}
          </div>
          <div style={{ marginTop: 'var(--space-md)', fontSize: '0.82rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
            <AlertTriangle size={12} />
            Le API Key garantiscono accesso server-to-server (es. SAS Viya) ignorando il Single Sign-On interattivo.
          </div>
        </div>
      )}

      </>)}

      {activeTab === 'llm' && (<>
      {/* Validation Settings */}
      {isAdmin && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Shield size={20} style={{ color: 'var(--accent-cyan)' }} /> Parametri LLM (input, output e creatività)
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)', maxWidth: 900 }}>
            Configurazione dei parametri usati dagli agent AI di DocuMind (classificazione, generazione template, estrazione campi, validazione qualità).
            I primi tre limiti controllano quanto testo del documento viene inviato all'LLM per ciascuna operazione;
            <strong> Temperatura</strong> e <strong>Max Token</strong> sono parametri globali condivisi da tutti gli agent.
            Tutti i valori si applicano <strong>per tenant</strong>: ogni ente può avere la propria configurazione.
          </p>
          <div style={{ display: 'flex', flexDirection: 'row', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
            
            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Classificazione
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Caratteri di testo OCR inviati al classificatore per identificare la categoria del documento (es. <code>fattura</code>, <code>contratto</code>). Aumentare per documenti con indicatori in fondo (timbri, firme); ridurre per contenere i costi LLM. Default: 10.000.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={500}
                  max={50000}
                  step={500}
                  value={classificationLimit}
                  onChange={e => { setClassificationLimit(e.target.value); setClassificationLimitDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => classificationLimitMutation.mutate()}
                  disabled={!classificationLimitDirty || classificationLimitMutation.isPending}>
                  {classificationLimitMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Generazione Template
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Caratteri del documento campione passati al template generator AI per dedurre lo schema dei campi da estrarre. Un valore alto migliora il dettaglio del template ma aumenta il costo. Default: 12.000.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={500}
                  max={50000}
                  step={500}
                  value={templateLimit}
                  onChange={e => { setTemplateLimit(e.target.value); setTemplateLimitDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => templateLimitMutation.mutate()}
                  disabled={!templateLimitDirty || templateLimitMutation.isPending}>
                  {templateLimitMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Estrazione — cap testo (cost-opt)
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Caratteri massimi del documento inviati all'LLM in estrazione (strategia STANDARD). Riduce i costi sui documenti lunghi. <strong>0 = nessun limite</strong> (testo completo). Default: 0.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={0}
                  max={200000}
                  step={1000}
                  value={extractionLimit}
                  onChange={e => { setExtractionLimit(e.target.value); setExtractionLimitDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => extractionLimitMutation.mutate()}
                  disabled={!extractionLimitDirty || extractionLimitMutation.isPending}>
                  {extractionLimitMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Validazione LLM (cost-opt)
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Quando eseguire la chiamata LLM di validazione. <strong>Auto</strong>: solo se il template ha business rules (altrimenti restano regole template + compliance). <strong>Mai</strong>: massimo risparmio, niente controllo anti-allucinazione. Default: Sempre.
              </p>
              <select
                className="form-select"
                style={{ width: '100%', fontSize: '0.8rem', padding: '6px 8px', background: 'var(--bg-secondary)', color: 'var(--text-primary)' }}
                value={llmValidationMode}
                onChange={e => { setLlmValidationMode(e.target.value); llmValidationModeMutation.mutate(e.target.value); }}
              >
                <option value="always">Sempre</option>
                <option value="auto">Auto (solo con business rules)</option>
                <option value="never">Mai</option>
              </select>
            </div>

            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Validazione Qualità
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Caratteri del documento inviati al validatore AI per verificare la coerenza dei campi estratti rispetto al testo originale e alle business rules del template. Default: 3.000.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={500}
                  max={50000}
                  step={500}
                  value={rawTextLimit}
                  onChange={e => { setRawTextLimit(e.target.value); setRawTextLimitDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => rawTextLimitMutation.mutate()}
                  disabled={!rawTextLimitDirty || rawTextLimitMutation.isPending}>
                  {rawTextLimitMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

            <div style={{ flex: '1 1 240px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Temperatura Base (Creatività)
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)', lineHeight: 1.5 }}>
                Controlla la <strong>creatività delle risposte LLM</strong>. Valore tra <code>0.0</code> (deterministico, sempre stessa risposta) e <code>1.0</code> (massima creatività). Default: <code>0.1</code>.
                <br /><br />
                <strong>Usato dagli agent così:</strong>
                <br />
                • <strong>Classificazione</strong>, <strong>Estrazione Campi</strong>, <strong>Validazione Qualità</strong>, <strong>Chat Assistant</strong>: valore identico a quello impostato qui (es. 0.1 = 0.1).
                <br />
                • <strong>Generazione Template</strong>: <em>valore + 0.1</em> automatico (saturato a 1.0). Esempio: se imposti 0.1 il template gen usa 0.2; se imposti 0.3 usa 0.4. Questo offset interno serve perché creare uno schema da zero richiede più esplorazione semantica rispetto a usarlo.
                <br /><br />
                <strong>Quando modificarla:</strong>
                <br />
                • <em>Aumentare</em> (es. 0.3-0.5) se i documenti sono molto variabili e gli agent danno risposte troppo "rigide".
                <br />
                • <em>Diminuire a 0.0</em> per riproducibilità massima (utile in test o audit).
                <br />
                • <strong>Sconsigliato sopra 0.7</strong>: rende classificazione/estrazione instabili.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={0.0}
                  max={1.0}
                  step={0.1}
                  value={llmTemperature}
                  onChange={e => { setLlmTemperature(e.target.value); setLlmTemperatureDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => llmTemperatureMutation.mutate()}
                  disabled={!llmTemperatureDirty || llmTemperatureMutation.isPending}>
                  {llmTemperatureMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

            <div style={{ flex: '1 1 200px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
              <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                Max Token (Output)
              </label>
              <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                Numero massimo di token nella risposta JSON generata dall'LLM per <strong>estrazione</strong> e <strong>generazione template</strong>. Aumentare per template con molti campi o documenti complessi (es. accordi multi-pagina). Valori troppo bassi causano output troncati e quindi fallimento del parsing JSON. Default: 8192.
              </p>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  type="number"
                  className="form-input"
                  style={{ width: 100, fontSize: '0.8rem', padding: '4px 8px' }}
                  min={1000}
                  max={32000}
                  step={500}
                  value={llmMaxTokens}
                  onChange={e => { setLlmMaxTokens(e.target.value); setLlmMaxTokensDirty(true); }}
                />
                <button
                  className="btn btn-primary btn-sm"
                  style={{ padding: '4px 10px' }}
                  onClick={() => llmMaxTokensMutation.mutate()}
                  disabled={!llmMaxTokensDirty || llmMaxTokensMutation.isPending}>
                  {llmMaxTokensMutation.isPending ? '...' : 'Salva'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}

      </>)}

      {activeTab === 'llm' && (<>
      {/* Model tiering: modello LLM per fase, scelto dal Catalogo Modelli (SuperAdmin) */}
      {isAdmin && (
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-xs)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            Modelli per fase (ottimizzazione costi)
          </h3>
          <p style={{ fontSize: '0.82rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-md)', maxWidth: 820 }}>
            Assegna a ciascuna fase un modello diverso per ridurre i costi: un modello economico per gli step
            semplici (classificazione, validazione, template) e quello più capace solo per l'<strong>estrazione</strong>.
            I modelli disponibili sono quelli del <strong>Catalogo Modelli</strong> definito nel pannello SuperAdmin
            (la connessione è quella del provider della voce). Scegli <em>«Default»</em> per usare il modello globale.
          </p>

          {(settings?.modelCatalog || []).length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-secondary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-md)' }}>
              Nessun modello nel catalogo. Chiedi al SuperAdmin di popolare il <strong>Catalogo Modelli</strong> (pannello SuperAdmin → Configurazione Sistema) per poter assegnare i modelli alle fasi.
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
                {[
                  { key: 'classification', label: 'Classificazione', hint: 'Sceglie la categoria. Task semplice → modello economico.' },
                  { key: 'template', label: 'Generazione Template', hint: 'Definisce lo schema (1 volta per categoria) → modello economico.' },
                  { key: 'extraction', label: 'Estrazione Campi', hint: 'Accuracy-critical → consigliato il modello più capace.' },
                  { key: 'validation', label: 'Validazione', hint: 'Controllo coerenza dei campi → modello economico.' },
                ].map(step => {
                  const curModel = stepModels[step.key] || '';
                  const catalog = settings.modelCatalog || [];
                  const stale = curModel && !catalog.some(m => m.model === curModel);
                  return (
                    <div key={step.key} style={{ flex: '1 1 260px', background: 'rgba(255,255,255,0.03)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-secondary)' }}>
                      <label style={{ display: 'block', fontWeight: 600, fontSize: 'var(--font-size-sm)', marginBottom: 4 }}>
                        {step.label}
                      </label>
                      <p style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-sm)' }}>
                        {step.hint}
                      </p>
                      <select
                        className="form-select"
                        style={{ width: '100%', fontSize: '0.8rem', padding: '6px 8px', background: 'var(--bg-secondary)' }}
                        value={curModel}
                        onChange={e => { setStepModels(prev => ({ ...prev, [step.key]: e.target.value })); setStepModelsDirty(true); }}
                      >
                        <option value="">Default (modello globale)</option>
                        {catalog.map(m => (
                          <option key={m.model} value={m.model}>
                            {(m.label || m.model)} · {m.provider} · ${m.inputPer1M}/${m.outputPer1M} 1M
                          </option>
                        ))}
                        {stale && <option value={curModel}>{curModel} (non più a catalogo)</option>}
                      </select>
                    </div>
                  );
                })}
              </div>

              <div style={{ marginTop: 'var(--space-md)', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => stepModelsMutation.mutate()}
                  disabled={!stepModelsDirty || stepModelsMutation.isPending}>
                  {stepModelsMutation.isPending ? 'Salvataggio...' : 'Salva modelli per fase'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      </>)}

      {activeTab === 'generale' && (<>
      {/* System Info */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Server size={20} style={{ color: 'var(--accent-green)' }} /> Informazioni Sistema
        </h3>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 'var(--space-lg)', fontSize: 'var(--font-size-sm)' }}>
          <div>
            <span style={{ color: 'var(--text-tertiary)' }}>Versione</span>
            <p style={{ fontWeight: 600 }}>DocuMind AI {import.meta.env.VITE_APP_VERSION || 'dev'}</p>
          </div>
          <div>
            <span style={{ color: 'var(--text-tertiary)' }}>Provider Default</span>
            <p style={{ fontWeight: 600 }}>{settings?.defaultLLMProvider || 'claude'}</p>
          </div>
          <div>
            <span style={{ color: 'var(--text-tertiary)' }}>Ruolo</span>
            <p style={{ fontWeight: 600 }}>{ROLE_LABELS[user?.role] || user?.role}</p>
          </div>
        </div>
      </div>

      </>)}

      {/* Dialogs */}
      {showCreateUser && (
        <UserDialog
          onClose={() => setShowCreateUser(false)}
          onSaved={() => refetchUsers()}
        />
      )}
      {editUser && (
        <UserDialog
          user={editUser}
          onClose={() => setEditUser(null)}
          onSaved={() => refetchUsers()}
        />
      )}
      {resetUserId && (
        <ResetPasswordDialog
          userId={resetUserId}
          onClose={() => setResetUserId(null)}
        />
      )}

      {/* MODAL: CREATE API KEY */}
      {showCreateApiKey && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div className="glass-card" style={{ width: '400px', padding: 'var(--space-lg)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)' }}>Genera API Key</h3>
            <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginBottom: 'var(--space-md)' }}>
              Verrà creato un Service Account collegato per l'accesso M2M (Read-Only).
            </p>
            <label className="form-label">Nome applicazione / Descrizione</label>
            <input 
              className="form-input" 
              value={newApiKeyName} 
              onChange={e => setNewApiKeyName(e.target.value)} 
              placeholder="es. SAS Viya Integration" 
              autoFocus
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-sm)', marginTop: 'var(--space-lg)' }}>
              <button className="btn btn-ghost" onClick={() => setShowCreateApiKey(false)}>Annulla</button>
              <button 
                className="btn btn-primary" 
                disabled={!newApiKeyName.trim() || createApiKeyMutation.isPending}
                onClick={() => createApiKeyMutation.mutate({ name: newApiKeyName, role: 'AUDITOR' })}
              >
                Genera Chiave
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SHOW RAW API KEY */}
      {newApiKeyData && (
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1100 }}>
          <div className="glass-card" style={{ width: '500px', padding: 'var(--space-xl)', border: '1px solid var(--accent-cyan)' }}>
            <h3 style={{ marginBottom: 'var(--space-md)', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <Key size={20} /> API Key Generata
            </h3>
            <div className="alert alert-warning" style={{ marginBottom: 'var(--space-md)' }}>
              <strong>ATTENZIONE:</strong> Copia subito la chiave qui sotto. Per motivi di sicurezza, non sarà mai più visualizzabile dopo aver chiuso questa finestra.
            </div>
            
            <label className="form-label">Chiave API (Bearer / x-api-key)</label>
            <div style={{ display: 'flex', gap: 8, marginBottom: 'var(--space-md)' }}>
              <input 
                className="form-input" 
                readOnly 
                value={newApiKeyData.apiKey} 
                style={{ fontFamily: 'monospace', color: 'var(--accent-green)' }}
              />
              <button className="btn btn-secondary" onClick={() => {
                navigator.clipboard.writeText(newApiKeyData.apiKey);
                showToast('Copiato negli appunti', 'info');
              }}>Copia</button>
            </div>

            <div style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginBottom: 'var(--space-lg)' }}>
              Service Account assegnato: <code>{newApiKeyData.serviceAccount}</code>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={() => setNewApiKeyData(null)}>Ho salvato la chiave</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
