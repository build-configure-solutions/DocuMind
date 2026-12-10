import { useSearchParams } from 'react-router-dom';
import AmbitoNavigator from '../components/workspace/AmbitoNavigator.jsx';
import DocumentsPage from './DocumentsPage.jsx';
import BatchPage from './BatchPage.jsx';
import CatalogPage from './CatalogPage.jsx';

/**
 * WorkspaceShell — "Workspaces" (redesign 4.0).
 *
 * Layout a 2 livelli: navigatore dell'ambito (L2) + pannello contenuto (L3).
 * Il pannello mostra il banco (DocumentsPage embedded) oppure, con `?view=ingestione`,
 * l'Elaborazione Batch (BatchPage embedded) — così l'Ingestione vive DENTRO il workspace,
 * col navigatore a fianco, coerente col resto. Tutto è pilotato dai parametri d'ambito in URL.
 */
export default function WorkspaceShell() {
  const [sp] = useSearchParams();
  const view = sp.get('view');
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(170px, 190px) 1fr', gap: 'var(--space-lg)', alignItems: 'start' }}>
      <AmbitoNavigator />
      <div style={{ minWidth: 0 }}>
        {view === 'ingestione' ? <BatchPage embedded />
          : view === 'catalog' ? <CatalogPage embedded />
          : <DocumentsPage embedded />}
      </div>
    </div>
  );
}
