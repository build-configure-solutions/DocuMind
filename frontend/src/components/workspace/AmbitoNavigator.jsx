import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../api/client.js';
import { useAmbito } from '../../hooks/useAmbito.js';
import {
  List, FlaskConical, FolderTree, Folder, Briefcase, ChevronRight, ChevronDown, Tag, Bookmark, X, Search,
} from 'lucide-react';
import { formatCategory } from '../../utils/labels.js';

const CATS_PREVIEW = 5; // tipologie mostrate prima di "+ altre N"

/**
 * AmbitoNavigator — pannello di navigazione di livello 2 (dentro "Workspaces").
 * Quattro ambiti: Tutti i documenti · Open Space · Per dipartimento e progetto · Per tipologia.
 * Le sezioni b/c/d sono menu collassabili con lo stesso stile. La CREAZIONE/gestione degli
 * ambiti vive nella voce L1 "Definizione ambito" (non più qui); il Batch è una voce L1 a sé.
 * Le aree dell'Open Space arrivano nel Lotto B (qui, per ora, un segnaposto).
 */
const itemStyle = (active) => ({
  display: 'flex', alignItems: 'center', gap: 8, padding: '6px 8px', borderRadius: 'var(--radius-sm)',
  fontSize: '0.8rem', cursor: 'pointer', userSelect: 'none',
  color: active ? 'var(--accent-cyan)' : 'var(--text-secondary)',
  background: active ? 'rgba(0,102,204,0.10)' : 'transparent',
});
const menuHeader = {
  display: 'flex', alignItems: 'center', gap: 6, padding: '7px 8px', marginTop: 2,
  fontSize: '0.82rem', color: 'var(--text-primary)', cursor: 'pointer', userSelect: 'none',
};
const secLabel = { fontSize: '0.75rem', textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-tertiary)', margin: '12px 0 4px', padding: '0 8px' };

function Caret({ open }) {
  return open
    ? <ChevronDown size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />
    : <ChevronRight size={13} style={{ color: 'var(--text-tertiary)', flexShrink: 0 }} />;
}

export default function AmbitoNavigator() {
  const { ambito, go } = useAmbito();
  const [openDept, setOpenDept] = useState({});
  const [openArea, setOpenArea] = useState({});
  const [openSec, setOpenSec] = useState({ open: true, catalog: true, tipologia: true });
  const toggleSec = (k) => setOpenSec(p => ({ ...p, [k]: !p[k] }));
  const [q, setQ] = useState('');
  const [showAllCats, setShowAllCats] = useState(false);
  const needle = q.trim().toLowerCase();
  const hit = (txt) => !needle || String(txt || '').toLowerCase().includes(needle);

  const { data: treeData } = useQuery({ queryKey: ['catalog-tree'], queryFn: () => api.getCatalogTree(), staleTime: 60000 });
  const treeAll = treeData?.tree || [];

  const { data: catData } = useQuery({ queryKey: ['compliance-categories'], queryFn: () => api.getComplianceCategories(), staleTime: 60000 });
  const categoriesAll = catData?.categories || [];

  const { data: areasData } = useQuery({ queryKey: ['areas'], queryFn: () => api.getAreas(), staleTime: 60000 });
  const areasAll = areasData?.areas || [];

  const queryClient = useQueryClient();
  const { data: views = [] } = useQuery({ queryKey: ['workspace-views'], queryFn: () => api.getWorkspaceViews(), staleTime: 30000 });

  const toggleDept = (id) => setOpenDept(p => ({ ...p, [id]: !p[id] }));

  // Ricerca: filtra dipartimenti/progetti, aree e tipologie (i rami con risultati si aprono da soli)
  const tree = needle
    ? treeAll.map(d => ({ ...d, progetti: (d.progetti || []).filter(p => hit(p.nome)) }))
      .filter(d => hit(d.nome) || d.progetti.length > 0)
    : treeAll;
  const filterAreas = (list) => list
    .map(a => ({ ...a, children: filterAreas(a.children || []) }))
    .filter(a => hit(a.nome) || a.children.length > 0);
  const areas = needle ? filterAreas(areasAll) : areasAll;
  const categories = categoriesAll.filter(c => hit(c) || hit(formatCategory(c)));
  const visibleCats = (needle || showAllCats) ? categories : categories.slice(0, CATS_PREVIEW);
  const isOpenDept = (id) => (needle ? true : !!openDept[id]);
  const isOpenArea = (id) => (needle ? true : !!openArea[id]);
  const toggleArea = (id) => setOpenArea(p => ({ ...p, [id]: !p[id] }));

  const renderArea = (a, depth = 0) => (
    <div key={a.id}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: depth * 14 }}>
        {a.children?.length > 0 ? (
          <span onClick={() => toggleArea(a.id)} style={{ cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex' }}>
            {isOpenArea(a.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
          </span>
        ) : <span style={{ width: 12, flexShrink: 0 }} />}
        <div style={{ ...itemStyle(ambito.areaId === a.id), flex: 1 }} onClick={() => go({ areaId: a.id })} title={a.nome}>
          <Folder size={13} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} />
          <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>{a.nome}</span>
          {a.docCount > 0 && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{a.docCount}</span>}
        </div>
      </div>
      {isOpenArea(a.id) && (a.children || []).map(c => renderArea(c, depth + 1))}
    </div>
  );

  // Applica un ambito salvato: converte le facce in parametri URL del banco
  const applyView = (v) => {
    const f = v.facets || {};
    const params = {};
    if (f.unassigned) params.unassigned = 'true';
    if (f.dipartimentoId) params.dipartimentoId = f.dipartimentoId;
    if (f.progettoId) params.progettoId = f.progettoId;
    if (f.fascicoloId) params.fascicoloId = f.fascicoloId;
    if (f.category) params.category = f.category;
    go(params);
  };
  const deleteView = async (e, id) => {
    e.stopPropagation();
    if (!window.confirm('Eliminare questo ambito salvato?')) return;
    try { await api.deleteWorkspaceView(id); queryClient.invalidateQueries({ queryKey: ['workspace-views'] }); } catch { /* noop */ }
  };

  return (
    <aside style={{ padding: 'var(--space-sm) var(--space-md) var(--space-md) 0', alignSelf: 'start', position: 'sticky', top: 'var(--space-md)', maxHeight: 'calc(100vh - 90px)', overflowY: 'auto', borderRight: '1px solid var(--border-primary)' }}>
      <div style={{ fontSize: '0.78rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', padding: '0 8px 8px' }}>Ambito di lavoro</div>
      <div style={{ position: 'relative', margin: '0 0 10px' }}>
        <Search size={13} style={{ position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-tertiary)' }} />
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Cerca ambito…" aria-label="Cerca ambito"
          style={{ width: '100%', padding: '6px 26px 6px 28px', fontSize: '0.82rem', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-primary)', background: 'var(--bg-input)', color: 'var(--text-primary)' }} />
        {q && <span onClick={() => setQ('')} title="Cancella" style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex' }}><X size={12} /></span>}
      </div>

      {/* a) Tutti i documenti */}
      <div style={itemStyle(ambito.scope === 'all')} onClick={() => go({})}>
        <List size={15} style={{ flexShrink: 0 }} /> Tutti i documenti
      </div>

      {/* b) Open Space — menu con aree (come c) e d) */}
      {(!needle || areas.length > 0 || hit('open space')) && (<>
      <div style={menuHeader}>
        <span onClick={() => toggleSec('open')} style={{ display: 'flex' }}><Caret open={openSec.open} /></span>
        <div style={{ ...itemStyle(ambito.scope === 'open' && !ambito.areaId), flex: 1, padding: '2px 6px' }} onClick={() => go({ unassigned: 'true' })}>
          <FlaskConical size={15} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} /> Open Space
        </div>
      </div>
      {openSec.open && (
        <div style={{ paddingLeft: 8 }}>
          {!needle && areas.length === 0 && (
            <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '2px 8px 4px 22px', lineHeight: 1.5 }}>
              Nessuna area. Si creano in <em>Definizione ambito</em>.
            </div>
          )}
          {areas.map(a => renderArea(a))}
        </div>
      )}

      </>)}
      {/* c) Per dipartimento e progetto */}
      {(!needle || tree.length > 0) && (<>
      <div style={menuHeader} onClick={() => toggleSec('catalog')}>
        <Caret open={openSec.catalog} />
        <FolderTree size={15} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} /> Dipartimenti e progetti
      </div>
      {openSec.catalog && (
        <div style={{ paddingLeft: 8 }}>
          {!needle && tree.length === 0 && <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '0 8px' }}>Nessun dipartimento</div>}
          {tree.map(dept => (
            <div key={dept.id}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                <span onClick={() => toggleDept(dept.id)} style={{ cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex' }}>
                  {isOpenDept(dept.id) ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </span>
                <div style={{ ...itemStyle(ambito.dipartimentoId === dept.id), flex: 1 }} onClick={() => go({ dipartimentoId: dept.id })} title={dept.nome}>
                  <FolderTree size={14} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{dept.nome}</span>
                  {dept._count?.documents > 0 && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{dept._count.documents}</span>}
                </div>
              </div>
              {isOpenDept(dept.id) && (dept.progetti || []).map(proj => (
                <div key={proj.id} style={{ ...itemStyle(ambito.progettoId === proj.id), marginLeft: 22 }} onClick={() => go({ progettoId: proj.id })} title={proj.nome}>
                  <Briefcase size={12} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} />
                  <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: '0.8rem' }}>{proj.nome}</span>
                  {proj._count?.documents > 0 && <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{proj._count.documents}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      )}

      </>)}
      {/* d) Per tipologia */}
      {(!needle || categories.length > 0) && (<>
      <div style={menuHeader} onClick={() => toggleSec('tipologia')}>
        <Caret open={openSec.tipologia} />
        <Tag size={15} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} /> Tipologie
        {categories.length > 0 && <span style={{ marginLeft: 'auto', fontSize: '0.72rem', color: 'var(--text-tertiary)' }}>{categories.length}</span>}
      </div>
      {openSec.tipologia && (
        <div style={{ paddingLeft: 8 }}>
          {!needle && categories.length === 0 && <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '0 8px' }}>Nessuna tipologia</div>}
          {visibleCats.map(cat => (
            <div key={cat} style={itemStyle(ambito.category === cat)} onClick={() => go({ category: cat })} title={formatCategory(cat)}>
              <Tag size={13} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} />
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{formatCategory(cat)}</span>
            </div>
          ))}
          {!needle && categories.length > CATS_PREVIEW && (
            <div style={{ ...itemStyle(false), color: 'var(--accent-blue)', fontSize: '0.8rem' }} onClick={() => setShowAllCats(v => !v)}>
              {showAllCats ? 'Mostra meno' : `+ altre ${categories.length - CATS_PREVIEW}`}
            </div>
          )}
          {needle && categories.length === 0 && <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)', padding: '0 8px' }}>Nessuna tipologia trovata</div>}
        </div>
      )}

      </>)}
      {/* Ambiti salvati (scorciatoie) */}
      {views.length > 0 && (
        <>
          <div style={secLabel}>Ambiti salvati</div>
          {views.map(v => (
            <div key={v.id} style={itemStyle(false)} onClick={() => applyView(v)} title={v.name}>
              <Bookmark size={13} style={{ flexShrink: 0, color: 'var(--text-tertiary)' }} />
              <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{v.name}</span>
              <span onClick={(e) => deleteView(e, v.id)} style={{ cursor: 'pointer', color: 'var(--text-tertiary)', display: 'flex' }} title="Elimina"><X size={12} /></span>
            </div>
          ))}
        </>
      )}
    </aside>
  );
}
