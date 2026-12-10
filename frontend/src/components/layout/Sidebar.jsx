import { NavLink, useLocation, useNavigate, useParams } from 'react-router-dom';
import { LayoutDashboard, FileText, Brain, CheckCircle, DollarSign, MessageSquare, Settings, LogOut, Building2, FolderOpen, Search, ChevronRight, ChevronDown, Folder, Briefcase, FolderTree, ShieldCheck, ShieldAlert, ClipboardList, Database, BookOpen, Fingerprint, LayoutGrid, Trash2, Shapes, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useAuthStore } from '../../stores/authStore.js';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api/client.js';
import { isWorkspaceUI } from '../../utils/featureFlags.js';
import { useState, useEffect, useRef, useCallback } from 'react';

const SIDEBAR_MIN = 180;
const SIDEBAR_MAX = 480;
const SIDEBAR_DEFAULT = 220;
const STORAGE_KEY = 'documind_sidebar_width';
const COLLAPSED_KEY = 'documind_sidebar_collapsed';
const SIDEBAR_COLLAPSED_WIDTH = 72;

function readCollapsed() {
  // Default: menu a icone; l'utente può espanderlo e la scelta viene ricordata
  try { return localStorage.getItem(COLLAPSED_KEY) !== '0'; } catch { return true; }
}
function savedWidth() {
  let saved = NaN;
  try { saved = parseInt(localStorage.getItem(STORAGE_KEY), 10); } catch { /* noop */ }
  return saved > 0 ? Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, saved)) : SIDEBAR_DEFAULT;
}

function setSidebarWidth(w) {
  document.documentElement.style.setProperty('--sidebar-width', w + 'px');
}

function useResizableSidebar() {
  const dragging = useRef(false);
  const startX = useRef(0);
  const startW = useRef(0);

  // Barra a icone (stato ricordato) oppure larghezza salvata
  const [collapsed, setCollapsed] = useState(readCollapsed);
  useEffect(() => {
    setSidebarWidth(collapsed ? SIDEBAR_COLLAPSED_WIDTH : savedWidth());
    try { localStorage.setItem(COLLAPSED_KEY, collapsed ? '1' : '0'); } catch { /* noop */ }
  }, [collapsed]);

  const onMouseDown = useCallback((e) => {
    e.preventDefault();
    dragging.current = true;
    startX.current = e.clientX;
    startW.current = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'), 10) || SIDEBAR_DEFAULT;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (e) => {
      if (!dragging.current) return;
      const newW = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, startW.current + e.clientX - startX.current));
      setSidebarWidth(newW);
    };

    const onMouseUp = () => {
      dragging.current = false;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      const current = parseInt(getComputedStyle(document.documentElement).getPropertyValue('--sidebar-width'), 10);
      localStorage.setItem(STORAGE_KEY, current);
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, []);

  return { onMouseDown, collapsed, toggleCollapsed: () => setCollapsed(c => !c) };
}

const BASE_NAV = [
  { section: 'Principale' },
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/forensic', label: 'Analisi Forense', icon: Fingerprint, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/documents', label: 'Document Analyzer', icon: FileText },
  { path: '/batch', label: 'Batch', icon: FolderOpen, roles: ['ADMIN', 'REVIEWER'] },
  { section: 'Catalogo' },
  { path: '/catalog', label: 'Catalogo', icon: Building2 },
  { section: 'Analisi', roles: ['ADMIN', 'REVIEWER'] },
  { path: '/review', label: 'Revisione', icon: CheckCircle, badge: true, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/schema-explorer', label: 'Schema Explorer', icon: Database, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/costs', label: 'Costi', icon: DollarSign, roles: ['ADMIN'] },
  { section: 'Intelligence' },
  { path: '/search', label: 'Ricerca', icon: Search },
  { path: '/assistant', label: 'AI Assistant', icon: MessageSquare },
  { section: 'Sistema' },
  { path: '/templates', label: 'Templates', icon: Brain },
  { path: '/compliance', label: 'Compliance', icon: ShieldCheck, roles: ['ADMIN'] },
  { path: '/risk', label: 'Registro Rischi', icon: ShieldAlert, roles: ['ADMIN', 'REVIEWER', 'AUDITOR'] },
  { path: '/audit',      label: 'Audit Log',  icon: ClipboardList, roles: ['ADMIN', 'AUDITOR'] },
  { path: '/settings',   label: 'Impostazioni', icon: Settings, roles: ['ADMIN'] },
  { path: '/help',       label: 'Guida',        icon: BookOpen },
];

/** Navigazione redesign 4.0 (flag WORKSPACE_UI): Document Analyzer + Catalogo + Batch → "Spazi di lavoro" */
const WORKSPACE_NAV = [
  { section: 'Principale' },
  { path: '/forensic', label: 'Analisi Forense', icon: Fingerprint, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/definizione-ambito', label: 'Definizione ambito', icon: Shapes, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/workspace', label: 'Workspaces', icon: LayoutGrid },
  { path: '/batch', label: 'Elaborazione batch', icon: FolderOpen, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/cestino', label: 'Cestino', icon: Trash2 },
  { section: 'Analisi' },
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/review', label: 'Revisione', icon: CheckCircle, badge: true, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/schema-explorer', label: 'Schema Explorer', icon: Database, roles: ['ADMIN', 'REVIEWER'] },
  { path: '/costs', label: 'Costi', icon: DollarSign, roles: ['ADMIN'] },
  { section: 'Intelligence' },
  { path: '/search', label: 'Ricerca', icon: Search },
  { path: '/assistant', label: 'AI Assistant', icon: MessageSquare },
  { section: 'Governance' },
  { path: '/templates', label: 'Templates', icon: Brain },
  { path: '/compliance', label: 'Compliance', icon: ShieldCheck, roles: ['ADMIN'] },
  { path: '/risk', label: 'Registro Rischi', icon: ShieldAlert, roles: ['ADMIN', 'REVIEWER', 'AUDITOR'] },
  { path: '/audit', label: 'Audit Log', icon: ClipboardList, roles: ['ADMIN', 'AUDITOR'] },
  { section: 'Sistema' },
  { path: '/settings', label: 'Impostazioni', icon: Settings, roles: ['ADMIN'] },
  { path: '/help', label: 'Guida', icon: BookOpen },
];

/** Compact catalog tree shown in sidebar under "Catalogo" */
function SidebarCatalogTree() {
  const navigate = useNavigate();
  const { tenantSlug } = useParams();
  const [openDept, setOpenDept] = useState({});

  const { data: treeData } = useQuery({
    queryKey: ['catalog-tree'],
    queryFn: () => api.getCatalogTree(),
    staleTime: 60000,
  });
  const tree = treeData?.tree || [];

  if (!tree.length) return null;

  const toggleDept = (id) => setOpenDept(p => ({ ...p, [id]: !p[id] }));

  return (
    <div style={{ marginLeft: 8, marginBottom: 4 }}>
      {tree.map(dept => (
        <div key={dept.id}>
          {/* Dipartimento row */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '3px 6px', borderRadius: 4, cursor: 'pointer', userSelect: 'none' }}
            onClick={() => toggleDept(dept.id)}>
            <span style={{ color: 'var(--text-tertiary)', flexShrink: 0 }}>
              {openDept[dept.id] ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
            </span>
            <FolderTree size={11} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
            <span
              onClick={(e) => { e.stopPropagation(); navigate(`/${tenantSlug}/documents?dipartimentoId=${dept.id}`); }}
              style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'pointer' }}
              title={dept.nome}
            >{dept.nome}</span>
            {dept._count?.documents > 0 && (
              <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', flexShrink: 0 }}>{dept._count.documents}</span>
            )}
          </div>



          {openDept[dept.id] && (dept.progetti || []).map(proj => (
            <div key={proj.id} style={{ marginLeft: 14 }}>
              <div
                onClick={() => navigate(`/${tenantSlug}/documents?progettoId=${proj.id}`)}
                style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '2px 6px', borderRadius: 4, cursor: 'pointer' }}>
                <Briefcase size={9} style={{ color: 'var(--accent-green)', flexShrink: 0 }} />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  title={proj.nome}>{proj.nome}</span>
                {proj._count?.documents > 0 && (
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-tertiary)', flexShrink: 0 }}>{proj._count.documents}</span>
                )}
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function Sidebar() {
  const location = useLocation();
  const { tenantSlug } = useParams();
  const logout = useAuthStore((s) => s.logout);
  const user = useAuthStore((s) => s.user);
  const [catalogOpen, setCatalogOpen] = useState(false);
  const { onMouseDown, collapsed, toggleCollapsed } = useResizableSidebar();

  const userRole = user?.role || 'USER';

  const { data: pendingData } = useQuery({
    queryKey: ['pending-reviews'],
    queryFn: () => api.getPendingReviews(),
    refetchInterval: 30000,
    enabled: userRole === 'ADMIN' || userRole === 'REVIEWER',
  });

  const pendingCount = pendingData?.count || 0;

  // Filter nav items: sections with roles are headers-only (not links)
  // Items with roles are filtered for visibility

  // Redesign 4.0: scegli la navigazione in base al feature flag (OFF → invariata)
  const navItems = isWorkspaceUI() ? WORKSPACE_NAV : BASE_NAV;

  // Filter nav items based on user role
  const visibleItems = navItems.filter(item => {
    if (!item.roles) return true;
    return item.roles.includes(userRole);
  });

  return (
    <aside className={`sidebar${collapsed ? ' collapsed' : ''}`} style={{ position: 'fixed' }}>
      <nav className="sidebar-nav">
        {visibleItems.map((item, idx) => {
          if (item.section) {
            return (
              <div key={idx} className="nav-section-title">
                <span>{item.section}</span>
              </div>
            );
          }

          // Calculate robust active path matching with tenantSlug injected
          const itemFullLink = `/${tenantSlug}${item.path === '/' ? '' : item.path}`;
          const isActive = item.path === '/'
            ? location.pathname === `/${tenantSlug}` || location.pathname === `/${tenantSlug}/`
            : location.pathname.startsWith(itemFullLink);

          const Icon = item.icon;

          // Special case: Catalog link gets an expand toggle
          if (item.path === '/catalog') {
            return (
              <div key={item.path}>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <NavLink
                    to={itemFullLink}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                    style={{ flex: 1 }}
                  >
                    <Icon className="nav-icon" size={20} />
                    <span className="nav-label" style={{ flex: 1 }}>{item.label}</span>
                  </NavLink>
                  {!collapsed && <button
                    onClick={() => setCatalogOpen(o => !o)}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px 6px', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center' }}
                    title={catalogOpen ? 'Nascondi albero' : 'Espandi albero'}>
                    {catalogOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>}
                </div>
                {catalogOpen && !collapsed && <SidebarCatalogTree />}
              </div>
            );
          }

          return (
            <NavLink
              key={item.path}
              to={itemFullLink}
              end={item.path === '/'}
              className={() => `nav-item ${isActive ? 'active' : ''}`}
              title={collapsed ? item.label : undefined}
            >
              <Icon className="nav-icon" size={20} />
              <span className="nav-label">{item.label}</span>
              {item.badge && pendingCount > 0 && (
                <span className="nav-badge">{pendingCount}</span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="sidebar-footer">
        <button
          className="nav-item"
          onClick={toggleCollapsed}
          title={collapsed ? 'Espandi il menu' : 'Riduci il menu a icone'}
          style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer' }}
        >
          {collapsed ? <PanelLeftOpen className="nav-icon" size={20} /> : <PanelLeftClose className="nav-icon" size={20} />}
          <span className="nav-label">Riduci menu</span>
        </button>
        <button
          className="nav-item"
          onClick={logout}
          title={collapsed ? 'Esci' : undefined}
          style={{ width: '100%', border: 'none', background: 'none', cursor: 'pointer' }}
        >
          <LogOut className="nav-icon" size={20} />
          <span className="nav-label">Esci</span>
        </button>
      </div>

      {/* Drag handle (solo a menu espanso) */}
      {!collapsed && <div
        onMouseDown={onMouseDown}
        style={{
          position: 'absolute', top: 0, right: 0, bottom: 0, width: 5,
          cursor: 'col-resize', zIndex: 10,
          background: 'transparent',
          transition: 'background 150ms',
        }}
        onMouseEnter={e => { e.currentTarget.style.background = 'rgba(127,178,229,0.35)'; }}
        onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
        title="Trascina per ridimensionare"
      />}
    </aside>
  );
}
