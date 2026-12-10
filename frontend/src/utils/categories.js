/**
 * Categorie documentali — specchio di backend/src/utils/constants.js
 * Unica sorgente di verità nel frontend: importare da qui, non hardcodare altrove.
 */
export const DOCUMENT_CATEGORIES = [
  
  // AREA CONTABILE / FISCALE
  { id: 'fattura', label: 'Fattura / Fattura Elettronica', icon: '🧾' },
  { id: 'nota_credito', label: 'Nota di Credito', icon: '🧾' },
  { id: 'f24_quietanza', label: 'F24 / Quietanza di Versamento', icon: '🏦' },
  { id: 'mandato_pagamento', label: 'Mandato / Distinta di Pagamento', icon: '💳' },
 
 // AREA GIURIDICA / CONTRATTUALE
  { id: 'contratto', label: 'Contratto', icon: '📝' },
  { id: 'determina', label: 'Determina Dirigenziale', icon: '📋' },
  { id: 'delibera', label: 'Delibera (Giunta o Consiglio)', icon: '🏛️' },
  { id: 'decreto', label: 'Decreto', icon: '⚖️' },
  { id: 'decreto_liquidazione', label: 'Decreto di Liquidazione', icon: '📋' },
  { id: 'avviso', label: 'Avviso / Bando / Manifestazione di Interesse', icon: '📢' },
  { id: 'pec_segnatura', label: 'PEC / Segnatura di Protocollo', icon: '📧' },
  
  // AREA REQUISITI E VERIFICHE (Codice Appalti)
  { id: 'durc', label: 'DURC', icon: '✅' },
  { id: 'gara_appalto', label: 'Documentazione Gara d\'Appalto', icon: '📑' },  
  { id: 'casellario_giudiziario', label: 'Casellario Giudiziario / Carichi Pendenti', icon: '⚖️' },
  { id: 'visura_registro_imprese', label: 'Visura Registro Imprese (CCIAA)', icon: '🏢' },
  { id: 'visura_camerale', label: 'Visura Camerale (CCIAA)', icon: '🏢' },
  { id: 'anagrafe_tributaria', label: 'Certificato Carichi Pendenti Illeciti Amministrativi', icon: '🏛️' },
  { id: 'lista_antiriciclaggio', label: 'Lista di Controllo Antiriciclaggio', icon: '🛡️' },
  { id: 'estratto_casellario_imprese', label: 'Estratto Casellario Imprese (ANAC)', icon: '📑' },
  { id: 'bilancio_esercizio', label: 'Bilancio d\'Esercizio', icon: '📈' },
  { id: 'carichi_fiscali', label: 'Carichi Fiscali (AdE)', icon: '🏛️' },
  { id: 'dgue', label: 'DGUE (Documento di Gara Unico Europeo)', icon: '🇪🇺' },
  { id: 'attestazione_soa', label: 'Attestazione SOA', icon: '🏗️' },
  { id: 'white_list', label: 'Certificazione Antimafia / White List', icon: '🛡️' },
  { id: 'prospetto_disabili', label: 'Prospetto Informativo Disabili (L.68/99)', icon: '♿' },
  { id: 'rapporto_genere', label: 'Rapporto Parità di Genere (PNRR)', icon: '⚖️' },
  { id: 'sanzioni_amministrative', label: 'Anagrafe Sanzioni Amm.ve da Reato', icon: '🚫' },
  
  // AREA TECNICA E PATRIMONIO
  { id: 'sal_certificato', label: 'Certificato di Pagamento / SAL', icon: '📊' },
  { id: 'certificato_esecuzione_lavori', label: 'Certificato Esecuzione Lavori (CEL)', icon: '🏗️' },
  { id: 'verbale_collaudo', label: 'Verbale di Collaudo', icon: '🔧' },
  { id: 'perizia', label: 'Perizia Tecnica', icon: '📐' },
  { id: 'relazione_tecnica', label: 'Relazione Tecnica / Illustrativa', icon: '📐' },
  { id: 'parere_regolarita', label: 'Parere di Regolarità Tecnica/Contabile', icon: '✍️' },
  { id: 'nulla_osta', label: 'Nulla Osta / Autorizzazione', icon: '✅' },
  { id: 'duvri_psc', label: 'Piano Sicurezza / DUVRI', icon: '🦺' },
  { id: 'certificato_energetico', label: 'Certificato Energetico (APE)', icon: '⚡' },
  { id: 'visura_ade', label: 'Visura Agenzia delle Entrate', icon: '🏛️' },
  { id: 'visura_catastale', label: 'Visura Catastale', icon: '🏠' },
  
  // AREA ANAGRAFICA / AUTOCERTIFICAZIONI
  { id: 'autocertificazione', label: 'Autocertificazione (DPR 445)/ Dichiarazione Sostitutiva', icon: '📝' },
  { id: 'atto_notorio', label: 'Dichiarazione Sostitutiva / Atto Notorio', icon: '✍️' },
  { id: 'certificato_anagrafico', label: 'Certificato Anagrafico / Stato Civile', icon: '👥' },
  { id: 'documento_identita', label: 'Documento d\'Identità', icon: '🪪' },
  
  // GDPR
  { id: 'nomina_responsabile_dati', label: 'Nomina Responsabile del Trattamento (GDPR)', icon: '🔐' },
  
  // GENERICI
  { id: 'ricevuta', label: 'Ricevuta', icon: '🧾' },
  { id: 'report', label: 'Report', icon: '📊' },
  { id: 'certificato', label: 'Certificato', icon: '📜' },
  { id: 'corrispondenza', label: 'Corrispondenza', icon: '✉️' },
  { id: 'modulo', label: 'Modulo', icon: '📋' },
  { id: 'altro', label: 'Altro', icon: '📄' },
];
