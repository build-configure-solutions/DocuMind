/**
 * AUTO-GENERATED — rigenerato da scripts/generate-skill-pack.js dallo Skill Studio.
 * Pack "PA Italia" (it-IT).
 *
 * Pack consolidato "PA Italia + NIS2": include le 9 categorie con area "sicurezza_nis2"
 * (Step 0 roadmap NIS2, vedi documentation/NIS2_DocuMind_Analisi.md). La sorgente unica e
 * riproducibile è src/services/skills/pack/pack.json: per modificare le categorie/skill,
 * editare il pack ed eseguire `npm run skills:generate` (oppure ri-esportare lo stato
 * corrente con `npm run skills:export`). Il test skillPack.test.js verifica l'allineamento.
 *
 * Sorgente unica delle categorie: consumata da constants.js (DOCUMENT_CATEGORIES) e da
 * extractorService.js (VALID_CATEGORIES = quelle con extractSkill:true).
 */

export const PACK_LOCALE = "it-IT";
export const PACK_NAME = "PA Italia";

export const CATEGORIES = [
  {
    "id": "fattura",
    "label": "Fattura / Fattura Elettronica",
    "icon": "🧾",
    "area": "contabile_fiscale",
    "extractSkill": true
  },
  {
    "id": "nota_credito",
    "label": "Nota di Credito",
    "icon": "🧾",
    "area": "contabile_fiscale",
    "extractSkill": true
  },
  {
    "id": "f24_quietanza",
    "label": "F24 / Quietanza di Versamento",
    "icon": "🏦",
    "area": "contabile_fiscale",
    "extractSkill": true
  },
  {
    "id": "mandato_pagamento",
    "label": "Mandato / Distinta di Pagamento",
    "icon": "💳",
    "area": "contabile_fiscale",
    "extractSkill": true
  },
  {
    "id": "contratto",
    "label": "Contratto",
    "icon": "📝",
    "area": "giuridica_contrattuale",
    "extractSkill": true
  },
  {
    "id": "determina",
    "label": "Determina Dirigenziale",
    "icon": "📋",
    "area": "giuridica_contrattuale",
    "extractSkill": true
  },
  {
    "id": "delibera",
    "label": "Delibera (Giunta o Consiglio)",
    "icon": "🏛️",
    "area": "giuridica_contrattuale",
    "extractSkill": true
  },
  {
    "id": "decreto",
    "label": "Decreto",
    "icon": "⚖️",
    "area": "giuridica_contrattuale",
    "extractSkill": false
  },
  {
    "id": "decreto_liquidazione",
    "label": "Decreto di Liquidazione",
    "icon": "📋",
    "area": "giuridica_contrattuale",
    "extractSkill": true
  },
  {
    "id": "avviso",
    "label": "Avviso / Bando / Manifestazione di Interesse",
    "icon": "📢",
    "area": "giuridica_contrattuale",
    "extractSkill": false
  },
  {
    "id": "pec_segnatura",
    "label": "PEC / Segnatura di Protocollo",
    "icon": "📧",
    "area": "giuridica_contrattuale",
    "extractSkill": true
  },
  {
    "id": "durc",
    "label": "DURC",
    "icon": "✅",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "gara_appalto",
    "label": "Documentazione Gara d'Appalto",
    "icon": "📑",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "casellario_giudiziario",
    "label": "Casellario Giudiziario / Carichi Pendenti",
    "icon": "⚖️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "visura_registro_imprese",
    "label": "Visura Registro Imprese (CCIAA)",
    "icon": "🏢",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "visura_camerale",
    "label": "Visura Camerale (CCIAA)",
    "icon": "🏢",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "anagrafe_tributaria",
    "label": "Certificato Carichi Pendenti Illeciti Amministrativi",
    "icon": "🏛️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "lista_antiriciclaggio",
    "label": "Lista di Controllo Antiriciclaggio",
    "icon": "🛡️",
    "area": "requisiti_verifiche",
    "extractSkill": false
  },
  {
    "id": "estratto_casellario_imprese",
    "label": "Estratto Casellario Imprese (ANAC)",
    "icon": "📑",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "bilancio_esercizio",
    "label": "Bilancio d'Esercizio",
    "icon": "📈",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "carichi_fiscali",
    "label": "Carichi Fiscali (AdE)",
    "icon": "🏛️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "dgue",
    "label": "DGUE (Documento di Gara Unico Europeo)",
    "icon": "🇪🇺",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "attestazione_soa",
    "label": "Attestazione SOA",
    "icon": "🏗️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "white_list",
    "label": "Certificazione Antimafia / White List",
    "icon": "🛡️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "prospetto_disabili",
    "label": "Prospetto Informativo Disabili (L.68/99)",
    "icon": "♿",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "rapporto_genere",
    "label": "Rapporto Parità di Genere (PNRR)",
    "icon": "⚖️",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "sanzioni_amministrative",
    "label": "Anagrafe Sanzioni Amm.ve da Reato",
    "icon": "🚫",
    "area": "requisiti_verifiche",
    "extractSkill": true
  },
  {
    "id": "sal_certificato",
    "label": "Certificato di Pagamento / SAL",
    "icon": "📊",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "certificato_esecuzione_lavori",
    "label": "Certificato Esecuzione Lavori (CEL)",
    "icon": "🏗️",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "verbale_collaudo",
    "label": "Verbale di Collaudo",
    "icon": "🔧",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "perizia",
    "label": "Perizia Tecnica",
    "icon": "📐",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "relazione_tecnica",
    "label": "Relazione Tecnica / Illustrativa",
    "icon": "📐",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "parere_regolarita",
    "label": "Parere di Regolarità Tecnica/Contabile",
    "icon": "✍️",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "nulla_osta",
    "label": "Nulla Osta / Autorizzazione",
    "icon": "✅",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "duvri_psc",
    "label": "Piano Sicurezza / DUVRI",
    "icon": "🦺",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "certificato_energetico",
    "label": "Certificato Energetico (APE)",
    "icon": "⚡",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "visura_ade",
    "label": "Visura Agenzia delle Entrate",
    "icon": "🏛️",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "visura_catastale",
    "label": "Visura Catastale",
    "icon": "🏠",
    "area": "tecnica_patrimonio",
    "extractSkill": true
  },
  {
    "id": "autocertificazione",
    "label": "Autocertificazione (DPR 445)/ Dichiarazione Sostitutiva",
    "icon": "📝",
    "area": "anagrafica",
    "extractSkill": true
  },
  {
    "id": "atto_notorio",
    "label": "Dichiarazione Sostitutiva / Atto Notorio",
    "icon": "✍️",
    "area": "anagrafica",
    "extractSkill": true
  },
  {
    "id": "certificato_anagrafico",
    "label": "Certificato Anagrafico / Stato Civile",
    "icon": "👥",
    "area": "anagrafica",
    "extractSkill": true
  },
  {
    "id": "documento_identita",
    "label": "Documento d'Identità",
    "icon": "🪪",
    "area": "anagrafica",
    "extractSkill": true
  },
  {
    "id": "nomina_responsabile_dati",
    "label": "Nomina Responsabile del Trattamento (GDPR)",
    "icon": "🔐",
    "area": "gdpr",
    "extractSkill": true
  },
  {
    "id": "policy_sicurezza",
    "label": "Policy / Procedura di Sicurezza ICT (NIS2)",
    "icon": "🔐",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "risk_assessment",
    "label": "Risk Assessment / Risk Register (NIS2)",
    "icon": "📊",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "nomina_ruolo_sicurezza",
    "label": "Nomina Ruolo Sicurezza (CISO/RTD/DPO)",
    "icon": "👤",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "incident_report",
    "label": "Incident Report (NIS2)",
    "icon": "🚨",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "piano_continuita",
    "label": "Piano di Continuità (BCP/DRP)",
    "icon": "♻️",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "questionario_sicurezza_fornitore",
    "label": "Questionario Sicurezza Fornitore (TPRM)",
    "icon": "📋",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "certificazione_iso",
    "label": "Certificazione ISO / Conformità",
    "icon": "🏅",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "dpa_accordo_trattamento",
    "label": "DPA / Accordo sul Trattamento dei Dati",
    "icon": "🔏",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "piano_formazione",
    "label": "Piano / Attestato Formazione Cyber",
    "icon": "🎓",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "access_control_policy",
    "label": "Access Control Policy",
    "icon": "🔑",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "asset_management_policy",
    "label": "Asset Management Policy",
    "icon": "🗂️",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "backup_recovery_policy",
    "label": "Backup & Recovery Policy",
    "icon": "💾",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "secure_sdlc_policy",
    "label": "Secure SDLC Policy",
    "icon": "🧑‍💻",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "physical_security_policy",
    "label": "Physical & Environmental Security Policy",
    "icon": "🏢",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "acceptable_use_policy",
    "label": "IT Acceptable Use Policy (AUP)",
    "icon": "📜",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "cryptography_standard",
    "label": "Cryptography Standard",
    "icon": "🔐",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "nomina_referente_nis2",
    "label": "Nomina Referente NIS2",
    "icon": "👤",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "risk_management_policy",
    "label": "Risk Management Policy",
    "icon": "🎯",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "vendor_risk_assessment",
    "label": "Vendor Risk Assessment (TPRM)",
    "icon": "🔍",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "cyber_insurance_policy",
    "label": "Cyber Insurance Policy",
    "icon": "🛡️",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "questionario_saq",
    "label": "Questionario Sicurezza SAQ (autovalutazione)",
    "icon": "📋",
    "area": "sicurezza_nis2",
    "extractSkill": true
  },
  {
    "id": "dpia_gdpr",
    "label": "DPIA (Valutazione d'Impatto GDPR)",
    "icon": "🔏",
    "area": "gdpr",
    "extractSkill": true
  },
  {
    "id": "whistleblowing_policy",
    "label": "Whistleblowing Policy",
    "icon": "📣",
    "area": "governance",
    "extractSkill": true
  },
  {
    "id": "code_of_conduct",
    "label": "Codice di Condotta / Etico",
    "icon": "🤝",
    "area": "governance",
    "extractSkill": true
  },
  {
    "id": "ricevuta",
    "label": "Ricevuta",
    "icon": "🧾",
    "area": "generici",
    "extractSkill": true
  },
  {
    "id": "report",
    "label": "Report",
    "icon": "📊",
    "area": "generici",
    "extractSkill": true
  },
  {
    "id": "certificato",
    "label": "Certificato",
    "icon": "📜",
    "area": "generici",
    "extractSkill": true
  },
  {
    "id": "corrispondenza",
    "label": "Corrispondenza",
    "icon": "✉️",
    "area": "generici",
    "extractSkill": true
  },
  {
    "id": "modulo",
    "label": "Modulo",
    "icon": "📋",
    "area": "generici",
    "extractSkill": true
  },
  {
    "id": "altro",
    "label": "Altro",
    "icon": "📄",
    "area": "generici",
    "extractSkill": true
  }
];

export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const EXTRACT_SKILL_CATEGORY_IDS = CATEGORIES.filter((c) => c.extractSkill).map((c) => c.id);
