import { memo, useState } from 'react';
import { Plus } from 'lucide-react';
import { DOCUMENT_CATEGORIES } from '../../utils/categories.js';

const CUSTOM_VALUE = '__custom__';

/**
 * Dialog to create a new DocumentTemplate, optionally pre-filling
 * fields from the current document's extracted fields.
 */
function CreateTemplateDialog({
  doc,
  newTemplate,
  setNewTemplate,
  newTemplateFields,
  setNewTemplateFields,
  createTemplateMutation,
  onClose,
}) {
  // Se la categoria corrente non è tra quelle standard, partiamo in modalità custom
  const isStandard = (val) => DOCUMENT_CATEGORIES.some(c => c.id === val);
  const [selectValue, setSelectValue] = useState(
    isStandard(newTemplate.category) ? newTemplate.category : (newTemplate.category ? CUSTOM_VALUE : '')
  );
  const [customCategory, setCustomCategory] = useState(
    isStandard(newTemplate.category) ? '' : (newTemplate.category || '')
  );

  const handleCategorySelectChange = (e) => {
    const val = e.target.value;
    setSelectValue(val);
    if (val === CUSTOM_VALUE) {
      // lascia il campo testo vuoto: l'utente lo compila
      setNewTemplate(p => ({ ...p, category: customCategory }));
    } else {
      setNewTemplate(p => ({ ...p, category: val }));
    }
  };

  const handleCustomCategoryChange = (e) => {
    const val = e.target.value.toLowerCase().replace(/\s+/g, '_');
    setCustomCategory(val);
    setNewTemplate(p => ({ ...p, category: val }));
  };

  const handleImportFromDoc = () => {
    if (!doc?.extractedFields) return;
    const fields = Object.entries(doc.extractedFields).map(([name, value]) => ({
      name,
      type: Array.isArray(value)
        ? 'array'
        : typeof value === 'number'
        ? 'number'
        : typeof value === 'boolean'
        ? 'boolean'
        : typeof value === 'object' && value !== null
        ? 'object'
        : 'string',
      required: true,
      description: '',
    }));
    setNewTemplateFields(fields);
  };

  const handleSubmit = () => {
    createTemplateMutation.mutate({
      name: newTemplate.name,
      category: newTemplate.category,
      description: newTemplate.description,
      fields: newTemplateFields.filter(f => f.name.trim()),
      promptTemplate: newTemplate.promptTemplate,
    });
  };

  const updateField = (i, patch) => {
    const f = [...newTemplateFields];
    f[i] = { ...f[i], ...patch };
    setNewTemplateFields(f);
  };

  const categoryIsValid = selectValue === CUSTOM_VALUE
    ? customCategory.trim().length > 0
    : selectValue.length > 0;

  return (
    <div
      style={{
        position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        className="glass-card"
        style={{ padding: 'var(--space-xl)', maxWidth: 640, width: '94%', maxHeight: '88vh', overflowY: 'auto' }}
        onClick={e => e.stopPropagation()}
      >
        <h3 style={{ marginBottom: 'var(--space-lg)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
          <Plus size={20} style={{ color: 'var(--accent-purple)' }} /> Crea Nuovo Template
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
          {/* Nome */}
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
              Nome Template *
            </label>
            <input
              className="form-input"
              placeholder="es. Fattura Elettronica"
              value={newTemplate.name}
              onChange={e => setNewTemplate(p => ({ ...p, name: e.target.value }))}
            />
          </div>

          {/* Categoria — select + eventuale custom */}
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>
              Categoria *
            </label>
            <select
              className="form-select"
              value={selectValue}
              onChange={handleCategorySelectChange}
              style={{ width: '100%' }}
            >
              <option value="" disabled>— Seleziona categoria —</option>
              {DOCUMENT_CATEGORIES.map(c => (
                <option key={c.id} value={c.id}>
                  {c.icon}  {c.label}
                </option>
              ))}
              <option value={CUSTOM_VALUE}>Categoria personalizzata…</option>
            </select>

            {/* Campo testo visibile solo se si sceglie "personalizzata" */}
            {selectValue === CUSTOM_VALUE && (
              <input
                className="form-input"
                style={{ marginTop: 6 }}
                placeholder="es. verbale_collaudo"
                value={customCategory}
                onChange={handleCustomCategoryChange}
                autoFocus
              />
            )}
            <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)' }}>
              {selectValue === CUSTOM_VALUE
                ? 'Usa lettere minuscole e _ al posto degli spazi'
                : 'Scegli dalla lista o seleziona "Categoria personalizzata"'}
            </span>
          </div>
        </div>

        {/* Descrizione */}
        <div style={{ marginBottom: 'var(--space-md)' }}>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Descrizione</label>
          <input
            className="form-input"
            placeholder="Descrizione opzionale del template"
            value={newTemplate.description}
            onChange={e => setNewTemplate(p => ({ ...p, description: e.target.value }))}
          />
        </div>

        {/* Fields editor */}
        <div style={{ marginBottom: 'var(--space-md)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
            <label style={{ fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Campi da Estrarre</label>
            <button
              className="btn btn-sm"
              style={{ padding: '3px 10px', fontSize: '0.78rem', background: 'rgba(0,102,204,0.1)', border: '1px solid rgba(0,102,204,0.3)', color: 'var(--accent-cyan)', borderRadius: 4, cursor: 'pointer' }}
              onClick={() => setNewTemplateFields(p => [...p, { name: '', type: 'string', required: false, description: '' }])}
            >
              <Plus size={11} /> Campo
            </button>
          </div>

          {/* Pre-fill from extracted fields */}
          {doc.extractedFields && newTemplateFields.length === 0 && (
            <button
              className="btn btn-sm btn-secondary"
              style={{ marginBottom: 'var(--space-sm)', fontSize: '0.78rem' }}
              onClick={handleImportFromDoc}
            >
              Importa campi dal documento corrente ({Object.keys(doc.extractedFields).length} campi)
            </button>
          )}

          {newTemplateFields.length > 0 && (
            <div style={{ border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 100px 60px 1fr 40px', gap: 0, background: 'rgba(0,102,204, 0.06)', padding: '6px 10px', fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
                <span>Nome</span><span>Tipo</span><span>Req</span><span>Descrizione</span><span></span>
              </div>
              {newTemplateFields.map((field, i) => (
                <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 100px 60px 1fr 40px', gap: 4, padding: '4px 10px', borderTop: '1px solid var(--border-primary)', alignItems: 'center' }}>
                  <input
                    className="form-input"
                    style={{ padding: '4px 6px', fontSize: '0.82rem' }}
                    placeholder="nome_campo"
                    value={field.name}
                    onChange={e => updateField(i, { name: e.target.value })}
                  />
                  <select
                    className="form-select"
                    style={{ padding: '4px 4px', fontSize: '0.78rem' }}
                    value={field.type}
                    onChange={e => updateField(i, { type: e.target.value })}
                  >
                    <option value="string">string</option>
                    <option value="number">number</option>
                    <option value="date">date</option>
                    <option value="boolean">boolean</option>
                    <option value="currency">currency</option>
                    <option value="array">array</option>
                    <option value="object">object</option>
                  </select>
                  <input
                    type="checkbox"
                    checked={field.required}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                    onChange={e => updateField(i, { required: e.target.checked })}
                  />
                  <input
                    className="form-input"
                    style={{ padding: '4px 6px', fontSize: '0.82rem' }}
                    placeholder="Descrizione"
                    value={field.description}
                    onChange={e => updateField(i, { description: e.target.value })}
                  />
                  <button
                    onClick={() => setNewTemplateFields(p => p.filter((_, j) => j !== i))}
                    style={{ background: 'none', border: 'none', color: 'var(--accent-red)', cursor: 'pointer', fontSize: '1rem', padding: 0 }}
                  >×</button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Prompt template */}
        <div style={{ marginBottom: 'var(--space-lg)' }}>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: 'var(--font-size-sm)' }}>Prompt di Estrazione (opzionale)</label>
          <textarea
            className="form-input"
            rows={3}
            placeholder="Prompt personalizzato per guidare l'estrazione dei campi..."
            value={newTemplate.promptTemplate}
            onChange={e => setNewTemplate(p => ({ ...p, promptTemplate: e.target.value }))}
            style={{ resize: 'vertical', fontFamily: 'inherit', fontSize: 'var(--font-size-sm)' }}
          />
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-md)', justifyContent: 'flex-end' }}>
          <button className="btn btn-secondary" onClick={onClose}>Annulla</button>
          <button
            className="btn btn-primary"
            disabled={createTemplateMutation.isPending || !newTemplate.name || !categoryIsValid}
            onClick={handleSubmit}
          >
            {createTemplateMutation.isPending
              ? <div className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} />
              : <><Plus size={14} /> Crea e Assegna Template</>}
          </button>
        </div>
      </div>
    </div>
  );
}

export default memo(CreateTemplateDialog);
