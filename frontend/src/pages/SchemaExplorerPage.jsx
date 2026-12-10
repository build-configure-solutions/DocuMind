import React, { useState, useEffect, useMemo } from 'react';
import { api } from '../api/client';
import { Download, Table, Database, FileText, CheckCircle, Clock, AlertTriangle, ChevronRight, Layers, Target } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';

export default function SchemaExplorerPage() {
  const { tenantSlug } = useParams();
  const [sp] = useSearchParams();

  // Ambito ereditato dalla URL (facce del banco: dipartimento/progetto/fascicolo/tipologia/selezione)
  const ambito = useMemo(() => ({
    dipartimentoId: sp.get('dipartimentoId') || '',
    progettoId: sp.get('progettoId') || '',
    fascicoloId: sp.get('fascicoloId') || '',
    areaId: sp.get('areaId') || '',
    category: sp.get('category') || '',
    ids: sp.get('ids') || '',
    unassigned: sp.get('unassigned') === 'true',
  }), [sp]);

  // --- tab state ---
  const [activeTab, setActiveTab] = useState('explorer');

  // --- explorer tab ---
  const [templates, setTemplates] = useState([]);
  const [selectedTemplate, setSelectedTemplate] = useState('');
  const [fields, setFields] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [error, setError] = useState(null);

  // --- multi-export tab ---
  const [multiSelections, setMultiSelections] = useState({}); // { [templateId]: Set<fieldId> }
  const [exportMode, setExportMode] = useState('project');
  const [joinField, setJoinField] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportLimit, setExportLimit] = useState(1000);
  const [arrayMode, setArrayMode] = useState('wide'); // 'wide' = colonne indicizzate | 'long' = riga per elemento
  const [arrayMax, setArrayMax] = useState(5);
  const [mergeNoKey, setMergeNoKey] = useState(true);      // Join: accorpa i doc senza chiave nell'unico valore
  const [dropEmptyColumns, setDropEmptyColumns] = useState(true); // Join: ometti colonne vuote
  const [multiLoading, setMultiLoading] = useState(false);
  const [multiError, setMultiError] = useState(null);

  // --- progetto/fascicolo selector + metadati export ---
  const [catalogTree, setCatalogTree] = useState([]);   // dipartimenti con progetti
  const [areasFlat, setAreasFlat] = useState([]);       // aree Open Space appiattite (id+nome)
  const [selectedProgettoId, setSelectedProgettoId] = useState('');
  const [fascicoli, setFascicoli] = useState([]);        // fascicoli del progetto selezionato
  const [selectedFascicoloId, setSelectedFascicoloId] = useState(''); // '' = tutti i fascicoli
  const [projectMeta, setProjectMeta] = useState(null);  // { templates, preview, totalDocs } | null
  const [loadingMeta, setLoadingMeta] = useState(false);
  // Selettore d'ambito locale (4.0): tipo + valore, inizializzato dall'ambito ereditato dall'URL.
  const [scopeKind, setScopeKind] = useState('project'); // project | dipartimento | area | tipologia | open
  const [scopeDipId, setScopeDipId] = useState('');
  const [scopeAreaId, setScopeAreaId] = useState('');
  const [scopeCategory, setScopeCategory] = useState('');
  const [categories, setCategories] = useState([]);

  useEffect(() => {
    loadTemplates();
    api.getCatalogTree().then(data => setCatalogTree(data?.tree || [])).catch(() => {});
    api.getAreas().then(data => {
      const out = [];
      const walk = (ns) => { for (const n of ns || []) { out.push({ id: n.id, nome: n.nome }); walk(n.children); } };
      walk(data?.areas || []);
      setAreasFlat(out);
    }).catch(() => {});
    api.getComplianceCategories().then(d => setCategories(d?.categories || [])).catch(() => {});
  }, []);

  // All'arrivo con un ambito nella URL: imposta tipo+valore del selettore, apri il tab export e
  // scegli un aggregatore compatibile (le modalità consolidate "project/fascicolo" richiedono un progetto).
  useEffect(() => {
    if (ambito.progettoId) { setScopeKind('project'); setSelectedProgettoId(ambito.progettoId); if (ambito.fascicoloId) setSelectedFascicoloId(ambito.fascicoloId); }
    else if (ambito.dipartimentoId) { setScopeKind('dipartimento'); setScopeDipId(ambito.dipartimentoId); }
    else if (ambito.areaId) { setScopeKind('area'); setScopeAreaId(ambito.areaId); }
    else if (ambito.category) { setScopeKind('tipologia'); setScopeCategory(ambito.category); }
    else if (ambito.unassigned) { setScopeKind('open'); }
    const arrived = ambito.progettoId || ambito.dipartimentoId || ambito.areaId || ambito.category || ambito.ids || ambito.unassigned;
    if (arrived) setActiveTab('multi-export');
    if (arrived && !ambito.progettoId) setExportMode('union');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Scope effettivo per meta + export = dimensione scelta nel selettore locale (+ selezione dal banco).
  const scopeParams = useMemo(() => {
    const s = {};
    if (ambito.ids) s.ids = ambito.ids; // selezione esplicita dal banco, indipendente dal tipo
    if (scopeKind === 'project') { if (selectedProgettoId) { s.progettoId = selectedProgettoId; if (selectedFascicoloId) s.fascicoloId = selectedFascicoloId; } }
    else if (scopeKind === 'dipartimento') { if (scopeDipId) s.dipartimentoId = scopeDipId; }
    else if (scopeKind === 'area') { if (scopeAreaId) s.areaId = scopeAreaId; }
    else if (scopeKind === 'tipologia') { if (scopeCategory) s.category = scopeCategory; }
    else if (scopeKind === 'open') { s.unassigned = 'true'; }
    return s;
  }, [scopeKind, selectedProgettoId, selectedFascicoloId, scopeDipId, scopeAreaId, scopeCategory, ambito.ids]);

  // Cambio tipo d'ambito: fuori dal "progetto" le modalità consolidate non valgono → torna a "union".
  const changeScopeKind = (k) => {
    setScopeKind(k);
    if (k !== 'project' && (exportMode === 'project' || exportMode === 'fascicolo')) setExportMode('union');
  };
  const hasScope = Object.keys(scopeParams).length > 0;

  useEffect(() => {
    if (selectedTemplate) {
      loadFields(selectedTemplate);
      loadTemplateDocs(selectedTemplate);
    } else {
      setFields([]);
      setDocuments([]);
    }
  }, [selectedTemplate]);

  const loadTemplates = async () => {
    try {
      const data = await api.getTemplates();
      setTemplates(data);
      if (data.length > 0) setSelectedTemplate(data[0].id);
    } catch (err) {
      setError(err.message);
    }
  };

  const loadFields = async (id) => {
    try {
      setLoading(true);
      const data = await api.getTemplateFields(id);
      setFields(data.fields || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadTemplateDocs = async (id) => {
    try {
      setLoadingDocs(true);
      const res = await api.getDocuments({ templateId: id, limit: 100 });
      setDocuments(res.documents || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingDocs(false);
    }
  };

  const handleDownloadCsv = async () => {
    try {
      setLoading(true);
      const blob = await api.exportCsv(selectedTemplate);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `export_${selectedTemplate}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusIcon = (status) => {
    switch(status) {
      case 'COMPLETED': return <CheckCircle size={14} style={{ color: 'var(--accent-green)' }} />;
      case 'FAILED': return <AlertTriangle size={14} style={{ color: 'var(--accent-red)' }} />;
      default: return <Clock size={14} style={{ color: 'var(--accent-blue)' }} />;
    }
  };

  // --- multi-export helpers ---
  const toggleField = (templateId, fieldId) => {
    setMultiSelections(prev => {
      const set = new Set(prev[templateId] || []);
      if (set.has(fieldId)) set.delete(fieldId); else set.add(fieldId);
      return { ...prev, [templateId]: set };
    });
  };

  // Tutti gli id selezionabili di un template: campi semplici + sotto-campi degli array
  const selectableIds = (treeFields) => {
    const ids = [];
    for (const f of treeFields) {
      if (f.isArray) for (const ch of (f.children || [])) ids.push(ch.id);
      else ids.push(f.id);
    }
    return ids;
  };

  const toggleAllFields = (templateId, treeFields) => {
    const ids = selectableIds(treeFields);
    setMultiSelections(prev => {
      const set = prev[templateId] || new Set();
      const allSelected = set.size === ids.length && ids.length > 0;
      return { ...prev, [templateId]: allSelected ? new Set() : new Set(ids) };
    });
  };

  const isAllSelected = (templateId, treeFields) => {
    const ids = selectableIds(treeFields);
    const set = multiSelections[templateId] || new Set();
    return ids.length > 0 && set.size === ids.length;
  };

  const isArrayAllSelected = (templateId, node) => {
    const set = multiSelections[templateId] || new Set();
    return node.children.length > 0 && node.children.every(ch => set.has(ch.id));
  };

  const toggleArrayAll = (templateId, node) => {
    setMultiSelections(prev => {
      const set = new Set(prev[templateId] || []);
      const all = node.children.every(ch => set.has(ch.id));
      node.children.forEach(ch => (all ? set.delete(ch.id) : set.add(ch.id)));
      return { ...prev, [templateId]: set };
    });
  };

  const selectedCount = () => Object.values(multiSelections).reduce((n, s) => n + s.size, 0);

  const activeTemplateIds = () => Object.entries(multiSelections)
    .filter(([, s]) => s.size > 0).map(([id]) => id);

  // Stima documenti = somma dei conteggi (dal meta) dei template con almeno un campo selezionato
  const estimatedDocs = () => {
    if (!projectMeta) return 0;
    const active = new Set(activeTemplateIds());
    return projectMeta.templates
      .filter(t => active.has(t.templateId))
      .reduce((n, t) => n + (t.docCount || 0), 0);
  };

  // Colonne selezionate per l'anteprima (campi semplici + sotto-campi array)
  const selectedColumns = () => {
    if (!projectMeta) return [];
    const multi = projectMeta.templates.length > 1;
    const prefix = (name) => (multi ? `${name} · ` : '');
    const cols = [];
    for (const t of projectMeta.templates) {
      const set = multiSelections[t.templateId] || new Set();
      for (const f of t.fields) {
        if (f.isArray) {
          for (const ch of (f.children || [])) {
            if (set.has(ch.id)) {
              cols.push({
                templateId: t.templateId, kind: 'array', arrayId: f.id, subId: ch.subId,
                title: `${f.id}[].${ch.subId}`,
                label: prefix(t.templateName) + `${f.title || f.id}[].${ch.title || ch.subId}`,
              });
            }
          }
        } else if (set.has(f.id)) {
          cols.push({
            templateId: t.templateId, kind: 'plain', field: f,
            title: f.id, label: prefix(t.templateName) + (f.title || f.id),
          });
        }
      }
    }
    return cols;
  };

  const fmtVal = (v) => v == null ? '' : (typeof v === 'object' ? JSON.stringify(v) : String(v));

  // Valore d'anteprima per un sotto-campo array: concatena i primi elementi disponibili
  const arrayPreviewVal = (row, col) => {
    const parts = [];
    for (let i = 0; i < 3; i++) {
      const v = row.values[`${col.arrayId}_${i}_${col.subId}`];
      if (v === undefined) break;
      parts.push(fmtVal(v));
    }
    return parts.join('  |  ');
  };

  // Candidati per la chiave di Join: campi distinti (per id) presenti nei tipi del progetto,
  // con indicazione di quanti tipi li contengono (i comuni a tutti vengono prima).
  const joinKeyCandidates = () => {
    if (!projectMeta) return [];
    const map = new Map(); // id -> { id, title, inCount }
    for (const t of projectMeta.templates) {
      for (const f of t.fields) {
        if (f.isArray) continue; // i sotto-campi array (per-elemento) non sono chiavi di join valide
        const e = map.get(f.id) || { id: f.id, title: f.title, inCount: 0 };
        e.inCount += 1;
        if (!e.title && f.title) e.title = f.title;
        map.set(f.id, e);
      }
    }
    const total = projectMeta.templates.length;
    return [...map.values()]
      .map(e => ({ ...e, common: e.inCount === total }))
      .sort((a, b) => (b.inCount - a.inCount) || a.id.localeCompare(b.id));
  };

  // Carica i fascicoli quando cambia il progetto (e resetta la selezione fascicolo)
  useEffect(() => {
    setSelectedFascicoloId('');
    if (!selectedProgettoId) { setFascicoli([]); return; }
    api.getFascicoli(selectedProgettoId).then(setFascicoli).catch(() => setFascicoli([]));
  }, [selectedProgettoId]);

  // Carica metadati export (template + campi + anteprima) per il progetto/fascicolo + filtri data
  useEffect(() => {
    if (!hasScope) { setProjectMeta(null); setMultiSelections({}); return; }
    setLoadingMeta(true);
    setMultiSelections({});
    const params = { ...scopeParams };
    if (dateFrom) params.dateFrom = dateFrom;
    if (dateTo) params.dateTo = dateTo;
    api.getExportMeta(params)
      .then(data => setProjectMeta(data))
      .catch(() => setProjectMeta({ templates: [], preview: [], totalDocs: 0 }))
      .finally(() => setLoadingMeta(false));
  }, [scopeParams, dateFrom, dateTo]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleMultiExport = async () => {
    setMultiError(null);
    const ids = activeTemplateIds();
    if (ids.length === 0) { setMultiError('Seleziona almeno un campo.'); return; }
    if (exportMode === 'join' && !joinField.trim()) { setMultiError('Inserisci il campo chiave per il join.'); return; }
    if (!hasScope) { setMultiError('Definisci un ambito (progetto, dipartimento, tipologia o selezione) prima di esportare.'); return; }
    if ((exportMode === 'project' || exportMode === 'fascicolo') && !selectedProgettoId) {
      setMultiError('Le modalità consolidate "una riga per progetto/fascicolo" richiedono un progetto selezionato.'); return;
    }
    setMultiLoading(true);
    try {
      const nameOf = (id) => projectMeta?.templates.find(t => t.templateId === id)?.templateName || id;
      const payload = {
        mode: exportMode,
        ...scopeParams,
        ...(exportMode === 'join' && { joinField: joinField.trim() }),
        ...(dateFrom && { dateFrom }),
        ...(dateTo && { dateTo }),
        limit: exportLimit,
        arrayMode,
        ...(arrayMode === 'wide' && { arrayMax }),
        ...(exportMode === 'join' && { mergeNoKey }),
        ...((exportMode === 'join' || exportMode === 'project' || exportMode === 'fascicolo') && { dropEmptyColumns }),
        selections: ids.map(templateId => ({
          templateId,
          templateName: nameOf(templateId),
          fields: [...(multiSelections[templateId] || [])],
        })),
      };
      const blob = await api.exportCsvMulti(payload);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `export_multi_${exportMode}_${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setMultiError(err.message);
    } finally {
      setMultiLoading(false);
    }
  };

  const selectedTemplateObj = templates.find(t => t.id === selectedTemplate);

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
        <div>
          <h1 style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
            <Database size={28} style={{ color: 'var(--accent-blue)' }} />
            Schema Explorer
          </h1>
          <p>Mappa e interroga i dati estratti dinamicamente, visualizza i documenti associati ed esporta in formato CSV.</p>
        </div>

        {activeTab === 'explorer' && selectedTemplate && (
          <button
            onClick={handleDownloadCsv}
            disabled={loading || documents.filter(d => d.status === 'COMPLETED').length === 0}
            className="btn btn-primary"
            style={{ padding: '10px 20px', fontSize: 'var(--font-size-md)' }}
          >
            <Download size={18} />
            Esporta Dati in CSV
          </button>
        )}
      </div>

      {/* TAB BAR */}
      <div style={{ display: 'flex', gap: 'var(--space-sm)', marginBottom: 'var(--space-xl)', borderBottom: '1px solid var(--border-primary)', paddingBottom: 0 }}>
        <button
          onClick={() => setActiveTab('explorer')}
          className={activeTab === 'explorer' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ borderRadius: 'var(--radius-md) var(--radius-md) 0 0', borderBottom: 'none', padding: '8px 20px' }}
        >
          <Database size={16} /> Esplora Schema
        </button>
        <button
          onClick={() => setActiveTab('multi-export')}
          className={activeTab === 'multi-export' ? 'btn btn-primary' : 'btn btn-secondary'}
          style={{ borderRadius: 'var(--radius-md) var(--radius-md) 0 0', borderBottom: 'none', padding: '8px 20px' }}
        >
          <Layers size={16} /> Export Multi-Template
        </button>
      </div>

      {/* ============================================================
          TAB: ESPLORA SCHEMA (vista esistente)
          ============================================================ */}
      {activeTab === 'explorer' && <>

      {error && (
        <div style={{ background: 'rgba(196,49,75, 0.1)', color: 'var(--accent-red)', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-lg)', border: '1px solid rgba(196,49,75, 0.2)' }}>
          {error}
        </div>
      )}

      {/* TEMPLATE SELECTOR */}
      <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)', display: 'flex', alignItems: 'center', gap: 'var(--space-lg)', flexWrap: 'wrap' }}>
        <label className="form-label" style={{ marginBottom: 0 }}>Seleziona Modello di Estrazione</label>
        <select
          value={selectedTemplate}
          onChange={(e) => setSelectedTemplate(e.target.value)}
          className="form-select"
          style={{ flex: 1, minWidth: '300px' }}
        >
          <option value="">-- Seleziona un Template --</option>
          {templates.map(t => (
            <option key={t.id} value={t.id}>{t.name} (Categoria: {t.category})</option>
          ))}
        </select>
      </div>

      {/* MAIN CONTENT GRID */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(400px, 1fr))', gap: 'var(--space-xl)' }}>
        
        {/* LEFT COLUMN: SCHEMA FIELDS */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-md)' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', fontSize: 'var(--font-size-xl)' }}>
              <Table size={20} style={{ color: 'var(--accent-purple)', marginRight: 8 }} />
              Struttura Dati
            </h2>
            {fields.length > 0 && (
              <span className="badge badge-purple" style={{ fontSize: 'var(--font-size-sm)', padding: '4px 12px' }}>
                {fields.length} Campi Mappati
              </span>
            )}
          </div>

          <div className="glass-card" style={{ flex: 1, height: '600px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {loading ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="spinner lg"></div>
              </div>
            ) : fields.length > 0 ? (
              <div className="table-container" style={{ flex: 1, overflowY: 'auto' }}>
                <table className="data-table">
                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)', zIndex: 10 }}>
                    <tr>
                      <th>Identificativo CSV</th>
                      <th>Tipo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {fields.map((f, i) => (
                      <tr key={i}>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <span style={{ color: 'var(--accent-blue)', fontFamily: 'monospace', fontWeight: 600 }}>{f.id}</span>
                            <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginTop: 4 }} title={f.title}>{f.title}</span>
                          </div>
                        </td>
                        <td>
                          <span className={`badge ${f.type === 'string' ? 'badge-green' : f.type === 'number' ? 'badge-yellow' : f.type === 'date' ? 'badge-purple' : 'badge-gray'}`}>
                            {f.type}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : selectedTemplate ? (
              <div className="empty-state" style={{ flex: 1, justifyContent: 'center' }}>
                <p>Nessun campo strutturato definito per questo template.</p>
              </div>
            ) : (
              <div className="empty-state" style={{ flex: 1, justifyContent: 'center' }}>
                <p>Seleziona un template per visualizzare il suo schema dati.</p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: ASSOCIATED DOCUMENTS */}
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-md)' }}>
            <h2 style={{ display: 'flex', alignItems: 'center', fontSize: 'var(--font-size-xl)' }}>
              <FileText size={20} style={{ color: 'var(--accent-green)', marginRight: 8 }} />
              Documenti Associati
            </h2>
            {documents.length > 0 && (
              <span className="badge badge-green" style={{ fontSize: 'var(--font-size-sm)', padding: '4px 12px' }}>
                {documents.length} Documenti
              </span>
            )}
          </div>

          <div className="glass-card" style={{ flex: 1, height: '600px', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {loadingDocs ? (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <div className="spinner lg"></div>
              </div>
            ) : documents.length > 0 ? (
              <div style={{ flex: 1, overflowY: 'auto', padding: 'var(--space-md)', display: 'flex', flexDirection: 'column', gap: 'var(--space-sm)' }}>
                {documents.map(doc => (
                  <Link 
                    to={`/${tenantSlug}/processing/${doc.id}`}
                    key={doc.id} 
                    style={{ 
                      display: 'block', 
                      background: 'var(--bg-input)', 
                      border: '1px solid var(--border-primary)', 
                      borderRadius: 'var(--radius-md)', 
                      padding: 'var(--space-md)', 
                      transition: 'all var(--transition-fast)' 
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent-blue)'; e.currentTarget.style.background = 'var(--bg-glass-hover)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-primary)'; e.currentTarget.style.background = 'var(--bg-input)'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', flex: 1, minWidth: 0, paddingRight: 'var(--space-md)' }}>
                        <div style={{ marginTop: 2, marginRight: 'var(--space-sm)' }}>
                          {getStatusIcon(doc.status)}
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <h3 style={{ fontSize: 'var(--font-size-sm)', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {doc.originalName}
                          </h3>
                          <div style={{ display: 'flex', alignItems: 'center', marginTop: 4, fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', gap: 'var(--space-md)' }}>
                            <span>Caricato: {new Date(doc.createdAt).toLocaleDateString()}</span>
                            <span>Stato: {doc.status}</span>
                          </div>
                        </div>
                      </div>
                      <ChevronRight size={20} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
                    </div>
                  </Link>
                ))}
              </div>
            ) : selectedTemplate ? (
              <div className="empty-state" style={{ flex: 1, justifyContent: 'center' }}>
                <div className="empty-icon"><FileText size={36} strokeWidth={1.5} /></div>
                <h3>Nessun documento processato</h3>
                <p>Non ci sono ancora documenti che utilizzano questo modello di estrazione.</p>
              </div>
            ) : (
              <div className="empty-state" style={{ flex: 1, justifyContent: 'center' }}>
                <p>I documenti associati appariranno qui.</p>
              </div>
            )}
          </div>
        </div>

      </div>

      </> /* fine tab explorer */}

      {/* ============================================================
          TAB: EXPORT MULTI-TEMPLATE
          ============================================================ */}
      {activeTab === 'multi-export' && (
        <div>
          {/* SELEZIONE PUNTUALE DAL BANCO (documenti scelti con le checkbox) */}
          {ambito.ids && (
            <div className="glass-card" style={{ padding: 'var(--space-md) var(--space-lg)', marginBottom: 'var(--space-lg)', borderLeft: '3px solid var(--accent-purple)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600, color: 'var(--accent-purple)' }}>
                <Target size={16} /> Selezione dal banco
              </span>
              <span className="badge badge-purple">{ambito.ids.split(',').filter(Boolean).length} documenti selezionati</span>
              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', marginLeft: 'auto' }}>
                L'export è limitato a questi documenti.
              </span>
            </div>
          )}

          {/* SELETTORE AMBITO — Progetto · Dipartimento · Area · Tipologia · Spazio aperto */}
          <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
            <h2 style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Database size={18} style={{ color: 'var(--accent-blue)' }} /> Ambito da esportare
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 'var(--space-md)' }}>
              {[['project', 'Progetto'], ['dipartimento', 'Dipartimento'], ['area', 'Area (Open Space)'], ['tipologia', 'Tipologia'], ['open', 'Spazio aperto']].map(([k, label]) => (
                <button key={k} onClick={() => changeScopeKind(k)} className="btn btn-sm"
                  style={{ background: scopeKind === k ? 'rgba(0,102,204,0.15)' : 'transparent', border: '1px solid var(--border-secondary)', color: scopeKind === k ? 'var(--accent-purple)' : 'var(--text-secondary)' }}>
                  {label}
                </button>
              ))}
            </div>

            {scopeKind === 'project' && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
                <select className="form-select" value={selectedProgettoId} onChange={e => setSelectedProgettoId(e.target.value)} style={{ minWidth: 320 }}>
                  <option value="">-- Seleziona un progetto --</option>
                  {catalogTree.map(dept => (
                    dept.progetti?.length > 0 && (
                      <optgroup key={dept.id} label={dept.nome}>
                        {dept.progetti.map(p => (<option key={p.id} value={p.id}>{p.codice} — {p.nome}</option>))}
                      </optgroup>
                    )
                  ))}
                </select>
                <select className="form-select" value={selectedFascicoloId} onChange={e => setSelectedFascicoloId(e.target.value)}
                  disabled={!selectedProgettoId || fascicoli.length === 0} style={{ minWidth: 260 }}
                  title={fascicoli.length === 0 ? 'Nessun fascicolo nel progetto' : 'Restringe l\'export a un singolo fascicolo'}>
                  <option value="">Tutti i fascicoli del progetto</option>
                  {fascicoli.map(f => (<option key={f.id} value={f.id}>{f.codice} — {f.nome}</option>))}
                </select>
              </div>
            )}

            {scopeKind === 'dipartimento' && (
              <select className="form-select" value={scopeDipId} onChange={e => setScopeDipId(e.target.value)} style={{ minWidth: 320 }}>
                <option value="">-- Seleziona un dipartimento --</option>
                {catalogTree.map(d => (<option key={d.id} value={d.id}>{d.nome}</option>))}
              </select>
            )}

            {scopeKind === 'area' && (
              areasFlat.length > 0 ? (
                <select className="form-select" value={scopeAreaId} onChange={e => setScopeAreaId(e.target.value)} style={{ minWidth: 320 }}>
                  <option value="">-- Seleziona un'area --</option>
                  {areasFlat.map(a => (<option key={a.id} value={a.id}>{a.nome}</option>))}
                </select>
              ) : (
                <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)', margin: 0 }}>Nessuna area definita. Creale in <em>Definizione ambito</em>.</p>
              )
            )}

            {scopeKind === 'tipologia' && (
              <select className="form-select" value={scopeCategory} onChange={e => setScopeCategory(e.target.value)} style={{ minWidth: 320 }}>
                <option value="">-- Seleziona una tipologia --</option>
                {categories.map(c => (<option key={c} value={c}>{c}</option>))}
              </select>
            )}

            {scopeKind === 'open' && (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)', margin: 0 }}>Esporta i documenti dello <strong>Spazio aperto</strong> (non catalogati).</p>
            )}
            {hasScope && projectMeta && !loadingMeta && (
              <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                {projectMeta.templates.length === 0
                  ? 'Nessun documento approvato trovato nell\'ambito.'
                  : `${projectMeta.totalDocs.toLocaleString()} documenti approvati · ${projectMeta.templates.length} ${projectMeta.templates.length === 1 ? 'tipo di documento' : 'tipi di documento'}.`}
              </p>
            )}
            {!hasScope && !loadingMeta && (
              <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>Scegli un ambito qui sopra (o arriva con un ambito dal banco) per elencare i tipi di documento da esportare.</p>
            )}
            {loadingMeta && (
              <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>Caricamento documenti dell'ambito…</p>
            )}
          </div>

          {/* FILTRI */}
          <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
            <h2 style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <Layers size={18} style={{ color: 'var(--accent-purple)' }} /> Opzioni di esportazione
            </h2>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-lg)', alignItems: 'flex-end' }}>
              <div>
                <label className="form-label">Data da</label>
                <input type="date" className="form-input" value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Data a</label>
                <input type="date" className="form-input" value={dateTo} onChange={e => setDateTo(e.target.value)} />
              </div>
              <div>
                <label className="form-label">Limite documenti</label>
                <input
                  type="number" min="1" max="5000" className="form-input"
                  style={{ width: 100 }}
                  value={exportLimit}
                  onChange={e => setExportLimit(Math.max(1, parseInt(e.target.value) || 1))}
                />
              </div>
              <div>
                <label className="form-label">Aggregazione righe</label>
                <select
                  className="form-select"
                  value={exportMode}
                  onChange={e => { const v = e.target.value; setExportMode(v); if (v !== 'union' && arrayMode === 'long') setArrayMode('wide'); }}
                  style={{ minWidth: 250 }}
                >
                  <option value="project">Una riga per progetto (consolidato)</option>
                  <option value="fascicolo">Una riga per fascicolo</option>
                  <option value="union">Una riga per documento (elenco)</option>
                  <option value="join">Accorpa per campo (avanzato)</option>
                </select>
              </div>
              <div>
                <label className="form-label">Array di oggetti</label>
                <div style={{ display: 'flex', gap: 'var(--space-md)', alignItems: 'center', height: 38 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="radio" value="wide" checked={arrayMode === 'wide'} onChange={() => setArrayMode('wide')} />
                    <span>Largo</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                    <input type="radio" value="long" checked={arrayMode === 'long'} onChange={() => { setArrayMode('long'); if (exportMode !== 'union') setExportMode('union'); }} />
                    <span>Lungo</span>
                  </label>
                </div>
              </div>
              {arrayMode === 'wide' && (
                <div>
                  <label className="form-label">Max elementi array</label>
                  <input
                    type="number" min="1" max="50" className="form-input"
                    style={{ width: 90 }}
                    value={arrayMax}
                    onChange={e => setArrayMax(Math.max(1, parseInt(e.target.value) || 1))}
                  />
                </div>
              )}
              {exportMode === 'join' && (
                <div>
                  <label className="form-label">Campo chiave join</label>
                  <select
                    className="form-select"
                    value={joinField}
                    onChange={e => setJoinField(e.target.value)}
                    style={{ minWidth: 260 }}
                    disabled={!projectMeta || projectMeta.templates.length === 0}
                  >
                    <option value="">-- Scegli il campo chiave --</option>
                    {joinKeyCandidates().map(c => {
                      const total = projectMeta?.templates.length || 0;
                      const suffix = total > 1 ? (c.common ? '  ✓ comune a tutti' : `  (${c.inCount}/${total} tipi)`) : '';
                      const label = `${c.id}${c.title && c.title !== c.id ? ' — ' + c.title : ''}${suffix}`;
                      return <option key={c.id} value={c.id}>{label}</option>;
                    })}
                  </select>
                </div>
              )}
            </div>

            {(exportMode === 'project' || exportMode === 'fascicolo') && (
              <>
                <p style={{ marginTop: 'var(--space-md)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                  {exportMode === 'project' ? (
                    <><strong>Una riga per progetto:</strong> un'unica riga che consolida i campi selezionati di tutti i tipi di documento del progetto. Per ogni tipo prende il documento <strong>più recente</strong>, riempiendo i campi vuoti con i precedenti.</>
                  ) : (
                    <><strong>Una riga per fascicolo:</strong> una riga per ciascun fascicolo del progetto (più una riga "(senza fascicolo)" per i documenti non in un fascicolo), consolidando i campi come nella modalità progetto. I fascicoli senza documenti vengono omessi.</>
                  )}
                </p>
                <div style={{ marginTop: 'var(--space-sm)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 'var(--font-size-sm)' }}>
                    <input type="checkbox" checked={dropEmptyColumns} onChange={e => setDropEmptyColumns(e.target.checked)} />
                    <span>Ometti le colonne completamente vuote</span>
                  </label>
                </div>
              </>
            )}
            {exportMode === 'union' && (
              <p style={{ marginTop: 'var(--space-md)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                <strong>Una riga per documento:</strong> ogni documento approvato è una riga; le colonne degli altri tipi rimangono vuote.
              </p>
            )}
            {exportMode === 'join' && (
              <>
                <p style={{ marginTop: 'var(--space-md)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                  <strong>Join:</strong> i documenti di tipi diversi con lo stesso valore nel campo chiave vengono uniti in un'unica riga.
                  Scegli come chiave un campo <strong>comune a tutti i tipi</strong> (es. il codice fiscale) per ottenere righe correttamente accorpate.
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-lg)', marginTop: 'var(--space-sm)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 'var(--font-size-sm)' }}>
                    <input type="checkbox" checked={mergeNoKey} onChange={e => setMergeNoKey(e.target.checked)} />
                    <span>Accorpa i documenti senza valore chiave (se c'è un solo valore, es. un progetto = un CUP)</span>
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 'var(--font-size-sm)' }}>
                    <input type="checkbox" checked={dropEmptyColumns} onChange={e => setDropEmptyColumns(e.target.checked)} />
                    <span>Ometti le colonne completamente vuote</span>
                  </label>
                </div>
              </>
            )}
            <p style={{ marginTop: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
              <strong>Array di oggetti</strong> (es. le righe di una fattura): {arrayMode === 'wide'
                ? <>modalità <strong>Largo</strong> — i sotto-campi diventano colonne ripetute per elemento (fino a {arrayMax}); resta una riga per documento.</>
                : <>modalità <strong>Lungo</strong> — ogni elemento dell'array genera una riga a sé (i campi del documento si ripetono). Disponibile solo con "una riga per documento".</>}
            </p>
          </div>

          {/* SELEZIONE CAMPI — checklist piatta (1 tipo) o raggruppata (più tipi) */}
          {selectedProgettoId && projectMeta && projectMeta.templates.length > 0 && (
          <div style={{ marginBottom: 'var(--space-xl)' }}>
            <h2 style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--space-md)' }}>
              Seleziona i campi da esportare
              {projectMeta.templates.length > 1 && (
                <span style={{ marginLeft: 'var(--space-sm)', fontSize: 'var(--font-size-sm)', fontWeight: 400, color: 'var(--text-tertiary)' }}>
                  ({projectMeta.templates.length} tipi di documento nel progetto)
                </span>
              )}
            </h2>
            {projectMeta.templates.map(t => {
              const showHeader = projectMeta.templates.length > 1;
              const selSet = multiSelections[t.templateId] || new Set();
              const selCount = selSet.size;
              return (
                <div key={t.templateId} className="glass-card" style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-md) var(--space-lg)' }}>
                  {/* Intestazione gruppo + seleziona tutti */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-md)', paddingBottom: 'var(--space-sm)', borderBottom: '1px solid var(--border-primary)', marginBottom: 'var(--space-sm)' }}>
                    <input
                      type="checkbox"
                      checked={isAllSelected(t.templateId, t.fields)}
                      ref={el => { if (el) el.indeterminate = selCount > 0 && !isAllSelected(t.templateId, t.fields); }}
                      onChange={() => toggleAllFields(t.templateId, t.fields)}
                      style={{ width: 16, height: 16, cursor: 'pointer', flexShrink: 0 }}
                    />
                    {showHeader ? (
                      <div style={{ flex: 1 }}>
                        <span style={{ fontWeight: 600 }}>{t.templateName}</span>
                        <span style={{ marginLeft: 'var(--space-sm)', fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>
                          {t.category} · {t.docCount} doc
                        </span>
                      </div>
                    ) : (
                      <span style={{ flex: 1, fontWeight: 600 }}>Seleziona tutti i campi</span>
                    )}
                    {selCount > 0 && (
                      <span className="badge badge-blue" style={{ fontSize: 'var(--font-size-xs)' }}>
                        {selCount} selezionat{selCount !== 1 ? 'i' : 'o'}
                      </span>
                    )}
                  </div>

                  {/* Campi */}
                  {(() => {
                    const plainFields = t.fields.filter(f => !f.isArray);
                    const arrayFields = t.fields.filter(f => f.isArray);
                    if (plainFields.length === 0 && arrayFields.length === 0) {
                      return (
                        <div style={{ padding: 'var(--space-sm)', color: 'var(--text-tertiary)', fontSize: 'var(--font-size-sm)' }}>
                          Nessun campo trovato per questo tipo di documento (né nello schema né nei documenti approvati).
                        </div>
                      );
                    }
                    return (
                      <>
                        {plainFields.length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 'var(--space-sm)' }}>
                            {plainFields.map(f => (
                              <label key={f.id} title={`${f.id}${f.title && f.title !== f.id ? ' — ' + f.title : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: '6px 8px', borderRadius: 'var(--radius-sm)', cursor: 'pointer', minWidth: 0, overflow: 'hidden', background: selSet.has(f.id) ? 'rgba(0,102,204,0.07)' : 'transparent' }}>
                                <input
                                  type="checkbox"
                                  checked={selSet.has(f.id)}
                                  onChange={() => toggleField(t.templateId, f.id)}
                                  style={{ width: 14, height: 14, cursor: 'pointer', flexShrink: 0 }}
                                />
                                <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                                  <span style={{ fontFamily: 'monospace', fontSize: 'var(--font-size-xs)', color: 'var(--accent-blue)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.id}</span>
                                  {f.title && f.title !== f.id && (
                                    <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.title}</span>
                                  )}
                                </span>
                                {f.fromData && (
                                  <span title="Campo rilevato dai documenti (non definito nello schema del template)" style={{ fontSize: 12, padding: '1px 5px', borderRadius: 4, flexShrink: 0, background: 'rgba(234,179,8,0.16)', color: '#ca8a04' }}>auto</span>
                                )}
                                <span className={`badge ${f.type === 'string' ? 'badge-green' : f.type === 'number' ? 'badge-yellow' : f.type === 'date' ? 'badge-purple' : 'badge-gray'}`} style={{ fontSize: 12, padding: '2px 6px', flexShrink: 0 }}>
                                  {f.type}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}

                        {/* Array di oggetti: blocco espanso con i sotto-campi */}
                        {arrayFields.map(af => (
                          <div key={af.id} style={{ marginTop: 'var(--space-sm)', border: '1px dashed var(--border-primary)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-sm) var(--space-md)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', marginBottom: 6 }}>
                              <input
                                type="checkbox"
                                checked={isArrayAllSelected(t.templateId, af)}
                                ref={el => { if (el) el.indeterminate = af.children.some(ch => selSet.has(ch.id)) && !isArrayAllSelected(t.templateId, af); }}
                                onChange={() => toggleArrayAll(t.templateId, af)}
                                style={{ width: 14, height: 14, cursor: 'pointer', flexShrink: 0 }}
                              />
                              <span style={{ fontFamily: 'monospace', fontSize: 'var(--font-size-xs)', color: 'var(--accent-purple)' }}>{af.id}</span>
                              <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)' }}>{af.title}</span>
                              <span className="badge badge-gray" style={{ fontSize: 12, padding: '2px 6px' }}>array · {af.children.length} sotto-campi</span>
                              {af.fromData && (
                                <span title="Array rilevato dai documenti (non definito nello schema del template)" style={{ fontSize: 12, padding: '1px 5px', borderRadius: 4, background: 'rgba(234,179,8,0.16)', color: '#ca8a04' }}>auto</span>
                              )}
                            </div>
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 'var(--space-sm)', paddingLeft: 'var(--space-md)' }}>
                              {af.children.map(ch => (
                                <label key={ch.id} title={`${ch.subId}${ch.title && ch.title !== ch.subId ? ' — ' + ch.title : ''}`} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-sm)', padding: '4px 8px', borderRadius: 'var(--radius-sm)', cursor: 'pointer', minWidth: 0, overflow: 'hidden', background: selSet.has(ch.id) ? 'rgba(168,85,247,0.08)' : 'transparent' }}>
                                  <input
                                    type="checkbox"
                                    checked={selSet.has(ch.id)}
                                    onChange={() => toggleField(t.templateId, ch.id)}
                                    style={{ width: 13, height: 13, cursor: 'pointer', flexShrink: 0 }}
                                  />
                                  <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
                                    <span style={{ fontFamily: 'monospace', fontSize: 'var(--font-size-xs)', color: 'var(--accent-blue)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.subId}</span>
                                    {ch.title && ch.title !== ch.subId && (
                                      <span style={{ fontSize: 'var(--font-size-xs)', color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{ch.title}</span>
                                    )}
                                  </span>
                                  {ch.fromData && (
                                    <span title="Campo rilevato dai documenti (non definito nello schema del template)" style={{ fontSize: 12, padding: '1px 5px', borderRadius: 4, flexShrink: 0, background: 'rgba(234,179,8,0.16)', color: '#ca8a04' }}>auto</span>
                                  )}
                                  <span className={`badge ${ch.type === 'string' ? 'badge-green' : ch.type === 'number' ? 'badge-yellow' : ch.type === 'date' ? 'badge-purple' : 'badge-gray'}`} style={{ fontSize: 12, padding: '2px 6px', flexShrink: 0 }}>
                                    {ch.type}
                                  </span>
                                </label>
                              ))}
                            </div>
                          </div>
                        ))}
                      </>
                    );
                  })()}
                </div>
              );
            })}
          </div>
          )}

          {/* ANTEPRIMA DATI — primi documenti approvati con i valori reali */}
          {selectedProgettoId && projectMeta && projectMeta.preview.length > 0 && (
          <div className="glass-card" style={{ padding: 'var(--space-lg)', marginBottom: 'var(--space-xl)' }}>
            <h2 style={{ fontSize: 'var(--font-size-lg)', marginBottom: 'var(--space-md)', display: 'flex', alignItems: 'center', gap: 'var(--space-sm)' }}>
              <FileText size={18} style={{ color: 'var(--accent-green)' }} /> Anteprima dati
              <span style={{ fontSize: 'var(--font-size-sm)', fontWeight: 400, color: 'var(--text-tertiary)' }}>
                (primi {projectMeta.preview.length} di {projectMeta.totalDocs.toLocaleString()} documenti approvati)
              </span>
            </h2>
            {selectedColumns().length === 0 ? (
              <p style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-tertiary)' }}>
                Seleziona dei campi qui sopra per vedere come verranno popolate le colonne del CSV.
              </p>
            ) : (
              <div className="table-container" style={{ overflowX: 'auto' }}>
                <table className="data-table">
                  <thead style={{ position: 'sticky', top: 0, background: 'var(--bg-secondary)' }}>
                    <tr>
                      <th>Documento</th>
                      {selectedColumns().map((c, i) => (
                        <th key={i} title={c.title}>{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {projectMeta.preview.map(row => (
                      <tr key={row._docId}>
                        <td style={{ maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row._filename}>
                          {row._filename}
                        </td>
                        {selectedColumns().map((c, i) => (
                          <td key={i} style={{ fontSize: 'var(--font-size-xs)' }}>
                            {row._templateId !== c.templateId ? '' : (c.kind === 'array' ? arrayPreviewVal(row, c) : fmtVal(row.values[c.field.id]))}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          )}

          {/* FOOTER: stima + bottone */}
          <div className="glass-card" style={{ padding: 'var(--space-lg)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 'var(--space-md)' }}>
            <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--text-secondary)' }}>
              {selectedCount() === 0 && <span>Nessun campo selezionato.</span>}
              {selectedCount() > 0 && (
                <span>
                  {selectedCount()} campo{selectedCount() !== 1 ? 'i' : ''} selezionat{selectedCount() !== 1 ? 'i' : 'o'} —
                  stima <strong>{estimatedDocs().toLocaleString()}</strong> documento{estimatedDocs() !== 1 ? 'i' : ''} (max {exportLimit.toLocaleString()})
                </span>
              )}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-sm)' }}>
              {multiError && (
                <div style={{ fontSize: 'var(--font-size-sm)', color: 'var(--accent-red)' }}>{multiError}</div>
              )}
              <button
                onClick={handleMultiExport}
                disabled={multiLoading || selectedCount() === 0}
                className="btn btn-primary"
                style={{ padding: '10px 24px' }}
              >
                {multiLoading ? <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Esportazione…</> : <><Download size={18} /> Scarica CSV</>}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
