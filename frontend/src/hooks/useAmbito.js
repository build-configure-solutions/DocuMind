import { useSearchParams, useNavigate, useParams } from 'react-router-dom';

/**
 * useAmbito — stato dell'"ambito di lavoro" derivato dalla URL.
 *
 * Fase 0 (redesign 4.0): l'ambito è codificato negli stessi parametri che il banco
 * (DocumentsPage) già comprende, così la shell può pilotarlo senza riscrivere la lista.
 *   - scope 'open'      → ?unassigned=true        (Spazio aperto / non ancora assegnati)
 *   - scope 'catalog'   → ?dipartimentoId | ?progettoId | ?fascicoloId
 *   - scope 'tipologia' → ?category=<finalCategory>
 *   - scope 'all'       → nessun parametro
 *
 * Fasi successive estenderanno questo hook con le "facce" componibili e gli ambiti salvati.
 */
export function useAmbito() {
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const { tenantSlug } = useParams();

  const dipartimentoId = sp.get('dipartimentoId') || '';
  const progettoId = sp.get('progettoId') || '';
  const fascicoloId = sp.get('fascicoloId') || '';
  const areaId = sp.get('areaId') || '';
  const category = sp.get('category') || '';
  const unassigned = sp.get('unassigned') === 'true';

  // Le aree vivono dentro l'Open Space → scope 'open' (root = unassigned, area specifica = areaId)
  let scope = 'all';
  if (unassigned || areaId) scope = 'open';
  else if (dipartimentoId || progettoId || fascicoloId) scope = 'catalog';
  else if (category) scope = 'tipologia';

  const ambito = { scope, dipartimentoId, progettoId, fascicoloId, areaId, category };

  /** Naviga al banco con i parametri d'ambito dati (oggetto chiave→valore). */
  const go = (params = {}) => {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v != null && v !== ''));
    const qs = new URLSearchParams(clean).toString();
    navigate(`/${tenantSlug}/workspace${qs ? `?${qs}` : ''}`);
  };

  return { ambito, go, tenantSlug };
}
