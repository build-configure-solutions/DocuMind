import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '../api/client.js';
import { useUIStore } from '../stores/uiStore.js';
import { useAuthStore } from '../stores/authStore.js';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Layers, FileText, CheckCircle, XCircle, ChevronRight, Tag, Hash, Shield,
  Edit3, Save, Plus, Trash2, AlertTriangle, RotateCcw, Wand2, ClipboardList } from 'lucide-react';
import { DOCUMENT_CATEGORIES } from '../utils/categories.js';

const FIELD_TYPES = ['string', 'number', 'date', 'boolean', 'currency', 'array', 'object'];
const CUSTOM_CAT_VALUE = '__custom__';
const STATUS_COLORS = { COMPLETED: 'green', CLASSIFIED: 'blue', REVIEWING: 'yellow', FAILED: 'red' };

/* ─── FieldRow (edit mode) ─── */
function FieldRow({ field, index, onChange, onRemove }) {
  return (
    <tr>
      <td style={{ padding: '4px 6px' }}>
        <input className="form-input" value={field.name} placeholder="nome_campo"
          style={{ fontFamily: 'monospace', fontSize: '0.82rem', padding: '4px 6px', color: 'var(--text-primary)', width: '100%', minWidth: 100 }}
          onChange={e => onChange(index, { ...field, name: e.target.value })} />
      </td>
      <td style={{ padding: '4px 6px' }}>
        <select className="form-select" value={field.type || 'string'}
          style={{ padding: '4px 6px', fontSize: '0.82rem', color: 'var(--text-primary)', width: '100%' }}
          onChange={e => onChange(index, { ...field, type: e.target.value })}>
          {FIELD_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </td>
      <td style={{ textAlign: 'center', padding: '4px 6px' }}>
        <input type="checkbox" checked={!!field.required}
          onChange={e => onChange(index, { ...field, required: e.target.checked })}
          style={{ cursor: 'pointer', width: 15, height: 15 }} />
      </td>
      <td style={{ padding: '4px 6px' }}>
        <input className="form-input" value={field.description || ''} placeholder="Descrizione..."
          style={{ fontSize: '0.82rem', padding: '4px 6px', color: 'var(--text-primary)', width: '100%', minWidth: 120 }}
          onChange={e => onChange(index, { ...field, description: e.target.value })} />
      </td>
      <td style={{ textAlign: 'center', padding: '4px 6px' }}>
        <button type="button" onClick={() => onRemove(index)}
          style={{ padding: '3px 7px', background: 'rgba(196,49,75,0.12)', border: '1px solid rgba(196,49,75,0.4)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-red)', display: 'flex', alignItems: 'center' }}>
          <Trash2 size={12} />
        </button>
      </td>
    </tr>
  );
}

/* ─── FieldRowReadonly (view mode with quick-delete) ─── */
function FieldRowReadonly({ field, onRemove, canEdit }) {
  return (
    <tr>
      <td style={{ fontFamily: 'monospace', fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.82rem', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={field.name}>{field.name}</td>
      <td><span className="badge badge-blue" style={{ fontSize: '10px' }}>{field.type}</span></td>
      <td style={{ textAlign: 'center' }}>
        {field.required ? <CheckCircle size={14} style={{ color: 'var(--accent-green)' }} /> : <XCircle size={14} style={{ color: 'var(--text-tertiary)' }} />}
      </td>
      <td style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={field.description}>{field.description || '—'}</td>
      <td style={{ textAlign: 'center' }}>
        {canEdit && (
        <button
          type="button"
          onClick={e => { e.preventDefault(); e.stopPropagation(); onRemove(); }}
          style={{ padding: '3px 7px', background: 'rgba(196,49,75,0.12)', border: '1px solid rgba(196,49,75,0.4)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-red)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Trash2 size={12} />
        </button>
        )}
      </td>
    </tr>
  );
}

/* ─── CreateFromDocDialog ─── */
function CreateFromDocDialog({ doc, onClose, onCreated }) {
  const showToast = useUIStore(s => s.showToast);
  const rawFields = doc.extractedFields || {};

  // Flatten nested structures: arrays-of-objects → field.subKey, plain objects → field.subKey
  const flattenFields = (obj, prefix = '') => {
    const result = [];
    for (const [key, value] of Object.entries(obj)) {
      const fullKey = prefix ? `${prefix}.${key}` : key;
      if (Array.isArray(value)) {
        if (value.length > 0 && typeof value[0] === 'object' && value[0] !== null) {
          // Array of objects → expand using first element as schema
          const subResult = flattenFields(value[0], fullKey);
          result.push(...subResult);
        } else {
          // Simple array of primitives
          result.push({ key: fullKey, value, displayValue: JSON.stringify(value).slice(0, 60) });
        }
      } else if (typeof value === 'object' && value !== null) {
        // Nested object → flatten recursively
        const subResult = flattenFields(value, fullKey);
        result.push(...subResult);
      } else {
        result.push({ key: fullKey, value, displayValue: value !== null && value !== undefined ? String(value).slice(0, 60) : '—' });
      }
    }
    return result;
  };

  const flatItems = flattenFields(rawFields); // [{key, value, displayValue}]

  const guessType = (value) => {
    if (typeof value === 'boolean') return 'boolean';
    if (typeof value === 'number') return 'number';
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}/.test(value)) return 'date';
      if (/^[\d.,]+\s*(€|\$|EUR)?$/.test(value?.trim())) return 'currency';
    }
    if (Array.isArray(value)) return 'array';
    if (typeof value === 'object' && value !== null) return 'object';
    return 'string';
  };

  // checkedMap keyed by flattened key
  const [checkedMap, setCheckedMap] = useState(() => {
    const m = {};
    flatItems.forEach(({ key }) => { m[key] = true; });
    return m;
  });
  const [name, setName] = useState(`Template ${doc.finalCategory || 'custom'} - custom`);
  const isStdCat = (v) => DOCUMENT_CATEGORIES.some(c => c.id === v);
  const initCat = doc.finalCategory || 'altro';
  const [selectCat, setSelectCat] = useState(isStdCat(initCat) ? initCat : CUSTOM_CAT_VALUE);
  const [customCat, setCustomCat] = useState(isStdCat(initCat) ? '' : initCat);
  const [category, setCategory] = useState(initCat);
  const [description, setDescription] = useState(`Creato da ${doc.originalName}`);

  const handleCatSelect = (e) => {
    const val = e.target.value;
    setSelectCat(val);
    if (val !== CUSTOM_CAT_VALUE) { setCategory(val); }
  };
  const handleCustomCat = (e) => {
    const val = e.target.value.toLowerCase().replace(/\s+/g, '_');
    setCustomCat(val);
    setCategory(val);
  };

  const createMutation = useMutation({
    mutationFn: (data) => api.createTemplate(data),
    onSuccess: (created) => {
      showToast('Template creato!', 'success');
      onCreated(created);
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const toggleField = (key) => setCheckedMap(prev => ({ ...prev, [key]: !prev[key] }));

  const selectAll = () => {
    const m = {};
    flatItems.forEach(({ key }) => { m[key] = true; });
    setCheckedMap(m);
  };
  const selectNone = () => {
    const m = {};
    flatItems.forEach(({ key }) => { m[key] = false; });
    setCheckedMap(m);
  };

  const selectedItems = flatItems.filter(({ key }) => checkedMap[key]);

  const handleCreate = () => {
    if (!name.trim()) { showToast('Inserisci un nome per il template', 'error'); return; }
    if (selectedItems.length === 0) { showToast('Seleziona almeno un campo', 'error'); return; }
    const fields = selectedItems.map(({ key, value }) => ({
      name: key,
      type: guessType(value),
      required: false,
      description: '',
    }));
    createMutation.mutate({ name: name.trim(), category, description, fields });
  };


  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 28, width: 'min(680px, 96vw)', maxHeight: '88vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <Wand2 size={20} style={{ color: 'var(--accent-purple)' }} />
          <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>Crea Template da Campi Estratti</h3>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: 16 }}>
          Documento: <strong style={{ color: 'var(--text-primary)' }}>{doc.originalName}</strong>
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
          <div>
            <label className="form-label">Nome Template *</label>
            <input className="form-input" value={name} onChange={e => setName(e.target.value)} style={{ color: 'var(--text-primary)' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 12 }}>
            <div>
              <label className="form-label">Categoria</label>
              <select
                className="form-select"
                value={selectCat}
                onChange={handleCatSelect}
                style={{ width: '100%', color: 'var(--text-primary)' }}
              >
                <option value="" disabled>— Seleziona categoria —</option>
                {DOCUMENT_CATEGORIES.map(c => (
                  <option key={c.id} value={c.id}>{c.icon}  {c.label}</option>
                ))}
                <option value={CUSTOM_CAT_VALUE}>Categoria personalizzata…</option>
              </select>
              {selectCat === CUSTOM_CAT_VALUE && (
                <input
                  className="form-input"
                  style={{ marginTop: 6, color: 'var(--text-primary)' }}
                  placeholder="es. verbale_collaudo"
                  value={customCat}
                  onChange={handleCustomCat}
                  autoFocus
                />
              )}
              <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 3 }}>
                {selectCat === CUSTOM_CAT_VALUE ? 'Minuscole e _ al posto degli spazi' : 'Scegli dalla lista o "Categoria personalizzata"'}
              </div>
            </div>
            <div>
              <label className="form-label">Descrizione</label>
              <input className="form-input" value={description} onChange={e => setDescription(e.target.value)} style={{ color: 'var(--text-primary)' }} />
            </div>
          </div>
        </div>

        <div style={{ marginBottom: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span style={{ fontWeight: 600, fontSize: '0.85rem', color: 'var(--text-primary)' }}>
              Seleziona i campi da includere ({selectedItems.length}/{flatItems.length})
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" onClick={selectAll} style={{ fontSize: '0.78rem', padding: '3px 10px', background: 'rgba(0,102,204,0.15)', border: '1px solid rgba(0,102,204,0.4)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-purple)' }}>Tutti</button>
              <button type="button" onClick={selectNone} style={{ fontSize: '0.78rem', padding: '3px 10px', background: 'rgba(100,116,139,0.1)', border: '1px solid rgba(100,116,139,0.3)', borderRadius: 4, cursor: 'pointer', color: 'var(--text-secondary)' }}>Nessuno</button>
            </div>
          </div>

          {flatItems.length === 0 ? (
            <div style={{ padding: 16, textAlign: 'center', color: 'var(--text-tertiary)', border: '1px dashed rgba(100,116,139,0.3)', borderRadius: 4 }}>
              Nessun campo estratto disponibile per questo documento.
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 8, maxHeight: 320, overflowY: 'auto', padding: 2 }}>
              {flatItems.map(({ key, value, displayValue }) => {
                const isChecked = !!checkedMap[key];
                const type = guessType(value);
                // Show parent prefix in muted color if the key has a dot
                const dotIdx = key.lastIndexOf('.');
                const parentPart = dotIdx > 0 ? key.slice(0, dotIdx + 1) : '';
                const leafPart = dotIdx > 0 ? key.slice(dotIdx + 1) : key;
                return (
                  <div key={key}
                    onClick={() => toggleField(key)}
                    style={{
                      display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 12px',
                      background: isChecked ? 'rgba(0,102,204,0.12)' : 'var(--bg-input)',
                      border: `1px solid ${isChecked ? 'rgba(0,102,204,0.5)' : 'rgba(51,65,85,0.5)'}`,
                      borderRadius: 4, cursor: 'pointer', userSelect: 'none', transition: 'all 0.12s'
                    }}>
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleField(key)}
                      onClick={e => e.stopPropagation()}
                      style={{ marginTop: 3, cursor: 'pointer', flexShrink: 0 }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontFamily: 'monospace', fontWeight: 600, fontSize: '0.8rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                        {parentPart && <span style={{ color: 'var(--text-tertiary)', fontWeight: 400 }}>{parentPart}</span>}
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 160 }}>{leafPart}</span>
                        <span style={{ fontSize: '0.72rem', padding: '1px 5px', background: 'rgba(0,102,204,0.2)', color: 'var(--accent-blue)', borderRadius: 4, flexShrink: 0 }}>{type}</span>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {displayValue || '—'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="btn btn-primary" onClick={handleCreate}
            disabled={createMutation.isPending || !name.trim() || selectedItems.length === 0}>
            {createMutation.isPending
              ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
              : <><Plus size={14} /> Crea Template ({selectedItems.length} campi)</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── ChangeTemplateDialog ─── */
function ChangeTemplateDialog({ doc, templates, onClose }) {
  const showToast = useUIStore(s => s.showToast);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [newTemplateId, setNewTemplateId] = useState(doc.templateId || '');

  const assignMutation = useMutation({
    mutationFn: () => api.assignDocumentTemplate(doc.id, newTemplateId),
    onSuccess: () => {
      showToast('Template assegnato', 'success');
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const assignAndRerunMutation = useMutation({
    mutationFn: async () => {
      await api.assignDocumentTemplate(doc.id, newTemplateId);
      return api.rerunPipeline(doc.id, { fromStep: 'extraction', provider: 'claude' });
    },
    onSuccess: () => {
      showToast('Template assegnato — pipeline riavviata dall\'estrazione', 'success');
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      navigate(`/processing/${doc.id}`);
      onClose();
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const currentTemplate = templates.find(t => t.id === doc.templateId);
  const selectedTemplate = templates.find(t => t.id === newTemplateId);
  const busy = assignMutation.isPending || assignAndRerunMutation.isPending;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}
      onClick={onClose}>
      <div className="glass-card" style={{ padding: 28, width: 'min(540px, 96vw)' }}
        onClick={e => e.stopPropagation()}>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <RotateCcw size={18} style={{ color: 'var(--accent-cyan)' }} />
          <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>Cambia Template Documento</h3>
        </div>

        <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', marginBottom: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          Documento: <strong style={{ color: 'var(--text-primary)' }}>{doc.originalName}</strong>
        </p>

        {currentTemplate && (
          <div style={{ padding: '8px 12px', background: 'rgba(100,116,139,0.1)', borderRadius: 4, marginBottom: 14, fontSize: '0.8rem', color: 'var(--text-tertiary)' }}>
            Template attuale: <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{currentTemplate.name}</span>
            <span className="badge badge-purple" style={{ fontSize: '9px', marginLeft: 8 }}>{currentTemplate.category}</span>
          </div>
        )}

        <div style={{ marginBottom: 16 }}>
          <label className="form-label">Nuovo template</label>
          <select className="form-select" value={newTemplateId} onChange={e => setNewTemplateId(e.target.value)} style={{ color: 'var(--text-primary)', width: '100%' }}>
            <option value="">— Seleziona template —</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name} [{t.category}] — {t.extractionSchema?.fields?.length || 0} campi</option>
            ))}
          </select>
          {selectedTemplate && (
            <div style={{ marginTop: 8, padding: '8px 12px', background: 'rgba(0,102,204,0.1)', borderRadius: 4, fontSize: '0.82rem', color: 'var(--accent-purple)' }}>
              Campi: {(selectedTemplate.extractionSchema?.fields || []).slice(0, 6).map(f => f.name).join(', ')}
              {(selectedTemplate.extractionSchema?.fields?.length || 0) > 6 ? '...' : ''}
            </div>
          )}
        </div>

        <div style={{ padding: '10px 14px', background: 'rgba(166,99,0,0.08)', border: '1px solid rgba(166,99,0,0.2)', borderRadius: 4, marginBottom: 20, fontSize: '0.8rem', color: 'var(--accent-yellow)' }}>
          <AlertTriangle size={13} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
          Rieseguendo dall'estrazione i campi precedenti verranno sostituiti con quelli del nuovo template.
        </div>

        <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button type="button" className="btn btn-secondary" onClick={() => assignMutation.mutate()}
            disabled={!newTemplateId || busy} style={{ color: 'var(--accent-cyan)' }}>
            {assignMutation.isPending ? <div className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> : <><Tag size={13} /> Solo Assegna</>}
          </button>
          <button type="button" className="btn btn-primary" onClick={() => assignAndRerunMutation.mutate()} disabled={!newTemplateId || busy}>
            {assignAndRerunMutation.isPending ? <div className="spinner" style={{ width: 13, height: 13, borderWidth: 2 }} /> : <><RotateCcw size={13} /> Assegna e Riesegui</>}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ─── Main Page ─── */
export default function TemplatesPage() {
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState(null);
  const [createFromDoc, setCreateFromDoc] = useState(null);
  const [changeTemplateDoc, setChangeTemplateDoc] = useState(null);
  const queryClient = useQueryClient();
  const showToast = useUIStore(s => s.showToast);
  const userRole = useAuthStore(s => s.user?.role || 'USER');
  const canEdit = userRole === 'ADMIN' || userRole === 'REVIEWER';

  const { data: templates = [], isLoading } = useQuery({ queryKey: ['templates'], queryFn: () => api.getTemplates() });

  const { data: selectedTemplate, isLoading: isLoadingDetail } = useQuery({
    queryKey: ['template', selectedId],
    queryFn: () => api.getTemplate(selectedId),
    enabled: !!selectedId,
  });

  const updateMutation = useMutation({
    mutationFn: (data) => api.updateTemplate(selectedId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['template', selectedId] });
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      showToast('Template aggiornato', 'success');
      setEditing(false); setEditData(null);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => api.deleteTemplate(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      showToast('Template eliminato', 'info');
      setSelectedId(null); setEditing(false);
    },
    onError: (err) => showToast(err.message, 'error'),
  });

  const startEditing = () => {
    if (!selectedTemplate) return;
    setEditData({
      name: selectedTemplate.name || '',
      description: selectedTemplate.description || '',
      fields: JSON.parse(JSON.stringify(selectedTemplate.extractionSchema?.fields || [])),
      promptTemplate: selectedTemplate.promptTemplate || '',
      validationRules: [...(selectedTemplate.validationRules || [])],
      businessRules: selectedTemplate.businessRules || '',
    });
    setEditing(true);
  };

  const handleFieldChange = (index, updated) => {
    const fields = [...editData.fields];
    fields[index] = updated;
    setEditData({ ...editData, fields });
  };

  const addField = () => setEditData({ ...editData, fields: [...editData.fields, { name: '', type: 'string', required: false, description: '' }] });
  
  const removeField = (index) => setEditData({ ...editData, fields: editData.fields.filter((_, i) => i !== index) });

  const handleSave = () => {
    const invalid = editData.fields.filter(f => !f.name?.trim());
    if (invalid.length > 0) { showToast('Tutti i campi devono avere un nome', 'error'); return; }
    updateMutation.mutate({
      name: editData.name, description: editData.description,
      extractionSchema: { fields: editData.fields },
      promptTemplate: editData.promptTemplate,
      validationRules: editData.validationRules,
      businessRules: editData.businessRules || null,
    });
  };

  // Quick remove a field without entering edit mode
  const quickRemoveField = (index) => {
    const currentFields = selectedTemplate?.extractionSchema?.fields || [];
    const newFields = currentFields.filter((_, i) => i !== index);
    updateMutation.mutate({ extractionSchema: { fields: newFields } });
  };

  const fields = selectedTemplate?.extractionSchema?.fields || [];
  const rules = selectedTemplate?.validationRules || [];
  const documents = selectedTemplate?.documents || [];

  return (
    <div>
      <div className="page-header">
        <h1>Templates di Estrazione</h1>
        <p>Gestisci i template per l'estrazione dei dati per categoria documentale</p>
      </div>

      {/* Two-column layout */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 320px) 1fr', gap: 'var(--space-lg)', alignItems: 'start' }}>

        {/* Left: Template List */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)' }}>
          <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)' }}>
            <Layers size={18} style={{ color: 'var(--accent-purple)' }} /> Templates ({templates.length})
          </h3>
          {isLoading ? <p style={{ color: 'var(--text-tertiary)' }}>Caricamento...</p>
            : templates.length === 0 ? (
              <div style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 24 }}>
                <div style={{ marginBottom: 8, color: 'var(--text-tertiary)' }}><ClipboardList size={32} strokeWidth={1.5} /></div>
                <p>Nessun template. Vengono generati automaticamente durante l'elaborazione.</p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {templates.map((tmpl) => (
                  <div key={tmpl.id} className="glass-card"
                    onClick={() => { setSelectedId(tmpl.id); setEditing(false); setEditData(null); }}
                    style={{ padding: 12, cursor: 'pointer', border: selectedId === tmpl.id ? '1px solid var(--accent-purple)' : undefined, transition: 'border-color 0.2s' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <Tag size={14} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                      <span style={{ fontWeight: 600, flex: 1, color: 'var(--text-primary)', fontSize: '0.85rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{tmpl.name}</span>
                      <ChevronRight size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                    </div>
                    <div style={{ display: 'flex', gap: 10, marginTop: 6, fontSize: '0.78rem', color: 'var(--text-tertiary)', flexWrap: 'wrap' }}>
                      <span><Hash size={10} style={{ verticalAlign: 'middle' }} /> {tmpl.extractionSchema?.fields?.length || 0} campi</span>
                      <span className={`badge badge-${tmpl.isActive ? 'green' : 'red'}`} style={{ fontSize: '9px' }}>{tmpl.isActive ? 'Attivo' : 'Off'}</span>
                      <span className="badge badge-purple" style={{ fontSize: '9px' }}>{tmpl.category}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>

        {/* Right: Template Detail */}
        <div className="glass-card" style={{ padding: 'var(--space-lg)', minWidth: 0, overflow: 'hidden' }}>
          {!selectedId ? (
            <div style={{ textAlign: 'center', padding: 40, color: 'var(--text-tertiary)' }}>
              <div style={{ color: 'var(--text-tertiary)' }}><ClipboardList size={40} strokeWidth={1.5} /></div>
              <p>Seleziona un template per visualizzarne i dettagli</p>
            </div>
          ) : isLoadingDetail ? (
            <div style={{ textAlign: 'center', padding: 40 }}><div className="spinner lg" /></div>
          ) : selectedTemplate ? (
            <div>
              {/* Header */}
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
                <Layers size={18} style={{ color: 'var(--accent-purple)', flexShrink: 0 }} />
                {editing ? (
                  <input className="form-input" value={editData.name}
                    onChange={e => setEditData({ ...editData, name: e.target.value })}
                    style={{ fontWeight: 700, fontSize: '1rem', flex: 1, color: 'var(--text-primary)', minWidth: 140 }} />
                ) : (
                  <h3 style={{ margin: 0, flex: 1, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{selectedTemplate.name}</h3>
                )}
                <span className="badge badge-purple" style={{ flexShrink: 0 }}>{selectedTemplate.category}</span>
                {!editing ? (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    {canEdit && (
                      <button type="button" className="btn btn-sm btn-primary" onClick={startEditing} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Edit3 size={13} /> Modifica
                      </button>
                    )}
                    {canEdit && (
                      <button type="button" className="btn btn-sm btn-secondary"
                        onClick={() => { if (window.confirm('Eliminare questo template?')) deleteMutation.mutate(selectedId); }}
                        disabled={deleteMutation.isPending}
                        style={{ display: 'flex', alignItems: 'center', gap: 4, color: 'var(--accent-red)' }}>
                        <Trash2 size={13} /> Elimina
                      </button>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                    <button type="button" className="btn btn-sm btn-secondary" onClick={() => { setEditing(false); setEditData(null); }}>Annulla</button>
                    <button type="button" className="btn btn-sm btn-primary" onClick={handleSave} disabled={updateMutation.isPending}
                      style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      {updateMutation.isPending ? <div className="spinner" style={{ width: 12, height: 12, borderWidth: 2 }} /> : <><Save size={13} /> Salva</>}
                    </button>
                  </div>
                )}
              </div>

              {/* Description */}
              {editing ? (
                <div style={{ marginBottom: 20 }}>
                  <label className="form-label">Descrizione</label>
                  <input className="form-input" value={editData.description}
                    onChange={e => setEditData({ ...editData, description: e.target.value })}
                    placeholder="Descrizione..." style={{ color: 'var(--text-primary)' }} />
                </div>
              ) : selectedTemplate.description ? (
                <p style={{ color: 'var(--text-secondary)', marginBottom: 20, fontSize: '0.85rem' }}>{selectedTemplate.description}</p>
              ) : null}

              {/* Schema Table */}
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <FileText size={15} style={{ color: 'var(--accent-cyan)' }} />
                  <h4 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                    Schema Estrazione ({editing ? editData.fields.length : fields.length} campi)
                  </h4>
                  {editing ? (
                    <button type="button" onClick={addField}
                      style={{ marginLeft: 'auto', padding: '3px 10px', background: 'rgba(0,128,85,0.1)', border: '1px solid rgba(0,128,85,0.35)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-green)', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.8rem' }}>
                      <Plus size={12} /> Campo
                    </button>
                  ) : (
                    <span style={{ marginLeft: 'auto', fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>rimuovi un campo singolo</span>
                  )}
                </div>
                <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', tableLayout: 'fixed' }}>
                    <colgroup>
                      <col style={{ width: editing ? '22%' : '24%' }} />
                      <col style={{ width: '14%' }} />
                      <col style={{ width: '12%' }} />
                      <col style={{ width: editing ? '40%' : '44%' }} />
                      <col style={{ width: '10%' }} />
                    </colgroup>
                    <thead>
                      <tr style={{ borderBottom: '1px solid rgba(51,65,85,0.6)' }}>
                        {['Campo', 'Tipo', 'Req.', 'Descrizione', ''].map(h => (
                          <th key={h} style={{ padding: '6px 8px', textAlign: 'left', fontSize: '0.78rem', color: 'var(--text-tertiary)', textTransform: 'uppercase', letterSpacing: '0.05em', whiteSpace: 'nowrap' }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {editing
                        ? editData.fields.map((f, i) => (
                          <FieldRow key={i} field={f} index={i} onChange={handleFieldChange} onRemove={removeField} />
                        ))
                        : fields.map((f, i) => (
                          <FieldRowReadonly key={i} field={f} canEdit={canEdit} onRemove={() => {
                            if (window.confirm(`Rimuovere il campo "${f.name}"?`)) quickRemoveField(i);
                          }} />
                        ))
                      }
                    </tbody>
                  </table>
                  {((editing && editData.fields.length === 0) || (!editing && fields.length === 0)) && (
                    <div style={{ textAlign: 'center', padding: 16, color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>
                      Nessun campo. {editing && 'Clicca "+ Campo" per aggiungere.'}
                    </div>
                  )}
                </div>
              </div>

              {/* Prompt */}
              <div style={{ marginBottom: 24 }}>
                <h4 style={{ margin: '0 0 10px', color: 'var(--text-primary)', fontSize: '0.9rem' }}>Prompt di Estrazione</h4>
                {editing ? (
                  <textarea className="form-textarea" value={editData.promptTemplate}
                    onChange={e => setEditData({ ...editData, promptTemplate: e.target.value })}
                    rows={8} placeholder="Inserisci il prompt..."
                    style={{ fontFamily: 'monospace', fontSize: '0.82rem', color: 'var(--text-primary)', background: 'var(--bg-input)', border: '1px solid rgba(0,102,204,0.4)', lineHeight: 1.6, width: '100%', boxSizing: 'border-box' }} />
                ) : (
                  <pre style={{ background: 'var(--bg-input)', border: '1px solid rgba(51,65,85,0.5)', borderRadius: 4, padding: 14, fontSize: '0.8rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 180, overflow: 'auto', color: 'var(--text-secondary)', margin: 0 }}>
                    {selectedTemplate.promptTemplate || 'Nessun prompt definito'}
                  </pre>
                )}
              </div>

              {/* Business Rules */}
              <div style={{ marginBottom: 24 }}>
                <h4 style={{ margin: '0 0 6px', color: 'var(--text-primary)', fontSize: '0.9rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Shield size={14} style={{ color: 'var(--accent-yellow)' }} /> Regole Business
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-tertiary)', marginBottom: 8 }}>
                  Regole in linguaggio naturale italiano. Documenti che le violano vengono marcati come <span style={{ color: 'var(--accent-red)', fontWeight: 600 }}>BATCH_ANOMALY</span>.
                </p>
                {editing ? (
                  <textarea className="form-textarea" value={editData.businessRules}
                    onChange={e => setEditData({ ...editData, businessRules: e.target.value })}
                    rows={5} placeholder="Es: Il CIG è obbligatorio. L'importo deve essere inferiore a 40.000 €. La data di scadenza deve essere futura."
                    style={{ fontSize: '0.82rem', color: 'var(--text-primary)', background: 'var(--bg-input)', border: '1px solid rgba(166,99,0,0.4)', lineHeight: 1.6, width: '100%', boxSizing: 'border-box' }} />
                ) : (
                  <pre style={{ background: 'var(--bg-input)', border: '1px solid rgba(51,65,85,0.5)', borderRadius: 4, padding: 14, fontSize: '0.82rem', whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 160, overflow: 'auto', color: selectedTemplate.businessRules ? 'var(--accent-yellow)' : 'var(--text-tertiary)', margin: 0 }}>
                    {selectedTemplate.businessRules || 'Nessuna regola business definita'}
                  </pre>
                )}
              </div>

              {/* Warning */}
              {editing && (
                <div style={{ padding: 12, background: 'rgba(166,99,0,0.08)', border: '1px solid rgba(166,99,0,0.2)', borderRadius: 4, marginBottom: 24, display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: '0.8rem', color: 'var(--accent-yellow)' }}>
                  <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>Le modifiche impattano l'elaborazione futura dei documenti con categoria <span className="badge badge-purple" style={{ fontSize: '9px', margin: '0 2px' }}>{selectedTemplate.category}</span>.</span>
                </div>
              )}

              {/* Validation Rules */}
              {rules.length > 0 && (
                <div style={{ marginBottom: 24 }}>
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                    <Shield size={14} style={{ color: 'var(--accent-yellow)' }} /> Regole Validazione
                  </h4>
                  {rules.map((rule, i) => (
                    <div key={i} className="glass-card" style={{ padding: '8px 12px', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`badge badge-${rule.severity === 'error' ? 'red' : 'yellow'}`} style={{ fontSize: '10px' }}>{rule.severity}</span>
                        <span style={{ fontFamily: 'monospace', fontSize: '0.8rem', color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{rule.type}: {rule.field || rule.expression || ''}</span>
                      </div>
                      {rule.message && <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: 2 }}>{rule.message}</div>}
                    </div>
                  ))}
                </div>
              )}

              {/* Documenti Associati */}
              {!editing && (
                <div>
                  <h4 style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 12, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                    <FileText size={14} style={{ color: 'var(--accent-green)' }} /> Documenti Associati ({selectedTemplate._count?.documents || 0})
                  </h4>
                  {documents.length === 0 ? (
                    <div style={{ textAlign: 'center', padding: 16, color: 'var(--text-tertiary)', fontSize: '0.82rem' }}>Nessun documento usa questo template</div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {documents.map((doc) => (
                        <div key={doc.id} className="glass-card" style={{ padding: '8px 12px', display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <FileText size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                          <span style={{ flex: 1, fontSize: '0.8rem', fontWeight: 500, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 }}>{doc.originalName}</span>
                          <span className={`badge badge-${STATUS_COLORS[doc.status] || 'blue'}`} style={{ fontSize: '9px', flexShrink: 0 }}>{doc.status}</span>
                          <span style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', flexShrink: 0 }}>{new Date(doc.createdAt).toLocaleDateString('it-IT')}</span>
                          {canEdit && (
                            <button type="button" onClick={() => setCreateFromDoc(doc)}
                              title="Crea template da campi estratti di questo documento"
                              style={{ padding: '3px 7px', background: 'rgba(0,102,204,0.12)', border: '1px solid rgba(0,102,204,0.3)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-purple)', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', flexShrink: 0 }}>
                              <Wand2 size={11} />
                            </button>
                          )}
                          <button type="button" onClick={() => setChangeTemplateDoc(doc)}
                            title="Assegna template diverso e riesegui"
                            style={{ padding: '3px 7px', background: 'rgba(0,102,204,0.1)', border: '1px solid rgba(0,102,204,0.3)', borderRadius: 4, cursor: 'pointer', color: 'var(--accent-cyan)', display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.78rem', flexShrink: 0 }}>
                            <RotateCcw size={11} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* Dialogs */}
      {createFromDoc && (
        <CreateFromDocDialog
          doc={createFromDoc}
          onClose={() => setCreateFromDoc(null)}
          onCreated={(created) => {
            queryClient.invalidateQueries({ queryKey: ['templates'] });
            setSelectedId(created.id);
          }}
        />
      )}
      {changeTemplateDoc && (
        <ChangeTemplateDialog
          doc={changeTemplateDoc}
          templates={templates}
          onClose={() => setChangeTemplateDoc(null)}
        />
      )}
    </div>
  );
}
