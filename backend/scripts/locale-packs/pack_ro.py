"""Pack ro-RO — pubblica amministrazione e appalti pubblici in Romania."""

ROLE = 'Sei un esperto di documenti della pubblica amministrazione romena e di achiziții publice.'

FORNITORE = [
    ('fornitore.ragioneSociale', 'string', 'denumirea furnizorului / prestatorului', True),
    ('fornitore.cui', 'string', 'CUI/CIF del fornitore (con eventuale prefisso RO)', True),
    ('fornitore.nrRegComert', 'string', 'numero di registro del commercio ONRC (J..)'),
    ('fornitore.indirizzo', 'string', 'sede'),
]
ACQUIRENTE = [
    ('acquirente.ragioneSociale', 'string', 'denumirea cumpărătorului / beneficiarului (es. autoritatea contractantă)', True),
    ('acquirente.cui', 'string', 'CUI/CIF dell\'acquirente'),
    ('acquirente.indirizzo', 'string', 'sede'),
]

RO = {
    'locale': 'ro-RO',
    'name': 'PA Romania',
    'country': 'Romania',
    'lang': 'rumeno',
    'currency': 'RON',
    'paContext': (
        "Sei un esperto della pubblica amministrazione romena, specializzato nell'analisi di documenti ufficiali in lingua rumena: "
        "fatture (factură, RO e-Factura ANAF), ordonanțări e ordine di pagamento, contratti di achiziție publică, hotărâri del consiglio "
        "locale, dispoziții del primar, certificati fiscali ANAF e locali, certificati constatatori ONRC, cazier judiciar e fiscal, DUAE, "
        "situații de lucrări, procese-verbale de recepție, autorizații de construire ed estratti di carte funciară.\n\n"
        "Conosci a fondo la struttura di ogni tipologia documentale e sai identificare:\n"
        "- I campi chiave per la validazione (CUI/CIF, CNP, numero ONRC, importi in lei, date, codice CPV, numero contratto e anunț SEAP/SICAP)\n"
        "- Le relazioni tra documenti diversi per crosscheck (es. CUI fattura = CUI contratto, certificat de atestare fiscală valido alla data "
        "di pagamento, importo fattura ≤ valore contratto)\n"
        "- I riferimenti normativi applicabili (Legea 98/2016 achiziții publice, HG 395/2016, Codul fiscal Legea 227/2015, OUG 120/2021 "
        "RO e-Factura, OUG 57/2019 Codul administrativ, Legea 273/2006 finanțele publice locale, Legea 50/1991, Legea 7/1996)\n\n"
        "Rispondi in italiano; i valori estratti restano in rumeno."
    ),
    'classifyRole': (
        "Sei un esperto classificatore di documenti della pubblica amministrazione romena.\n"
        "Conosci la terminologia e le formule fisse degli atti amministrativi, contabili e degli appalti pubblici in lingua rumena."
    ),
    'classifyContext': (
        "I documenti della PA romena sono disciplinati da:\n"
        "- Legea 98/2016 privind achizițiile publice e HG 395/2016 (norme metodologice)\n"
        "- OUG 57/2019 Codul administrativ (hotărâri, dispoziții)\n"
        "- Legea 227/2015 Codul fiscal e Legea 207/2015 Codul de procedură fiscală\n"
        "- OUG 120/2021 (RO e-Factura) e Legea 273/2006 (finanțele publice locale)\n\n"
        "I testi sono in rumeno, spesso con diacritici mancanti o errati dopo l'OCR (ş/ș, ţ/ț, ă→a)."
    ),
    'classifyRules': [
        'Distingui "hotarare" (atto collegiale: consiliul local/județean, Guvern — "HOTĂRĂȘTE") da "dispozitie" (atto del sindaco/presidente — "DISPUNE") e da "ordin_decizie" (ordine o decisione di ministro, prefetto, direttore)',
        'Distingui "certificat_atestare_fiscala" (ANAF, obblighi verso il bilancio dello Stato) da "certificat_fiscal_local" (Direcția de taxe și impozite locale del comune)',
        'Distingui "cazier_judiciar" (Poliția Română / IGPR) da "cazier_fiscal" (ANAF)',
        'Il "certificat_constatator" è emesso dall\'ONRC (Registrul Comerțului) e descrive la società; non confonderlo con un certificato fiscale',
        '"documentatie_atribuire" comprende fișa de date, caiet de sarcini e anunț de participare SEAP/SICAP; un contratto firmato è "contratto"',
        '"proces_verbal_receptie" riguarda la ricezione di lavori/beni/servizi; verbali di seduta del consiglio vanno in "hotarare" se contengono la decisione, altrimenti in "corrispondenza"',
        'Una "factură de stornare" o con importi negativi è "nota_credito", non "fattura"',
    ],
    'classifyExamples': [
        ('Fattura', 'FACTURĂ seria AB nr. 1234 din 15.03.2025. Furnizor: Construct Nord SRL, CUI RO12345678, J40/1234/2015. Cumpărător: Primăria Municipiului Cluj-Napoca, CUI 4305857. Baza impozabilă 10.000,00 lei, TVA 19% 1.900,00 lei, Total de plată 11.900,00 lei.',
         {'category': 'fattura', 'confidence': 0.97, 'reasoning': 'Intestazione "FACTURĂ", furnizor e cumpărător con CUI, base imponibile, TVA e totale in lei.', 'keyIndicators': ['FACTURĂ', 'Furnizor/Cumpărător', 'CUI', 'TVA', 'Total de plată']}),
        ('Dispoziția primarului', 'ROMÂNIA, JUDEȚUL IAȘI, PRIMĂRIA COMUNEI X. DISPOZIȚIA nr. 45 din 10.04.2025 privind numirea comisiei de recepție. Primarul comunei X, având în vedere prevederile art. 155 din OUG 57/2019, DISPUNE: Art. 1 Se numește comisia...',
         {'category': 'dispozitie', 'confidence': 0.95, 'reasoning': 'Atto del sindaco con formula "DISPUNE", numero e data della dispoziție, riferimento al Codul administrativ.', 'keyIndicators': ['DISPOZIȚIA nr.', 'Primarul', 'DISPUNE', 'OUG 57/2019']}),
        ('CASO NEGATIVO (certificato ANAF vs locale)', 'DIRECȚIA DE TAXE ȘI IMPOZITE LOCALE SECTOR 3. CERTIFICAT DE ATESTARE FISCALĂ pentru persoane juridice nr. 5678/2025. Contribuabil: Alfa SRL, CUI 23456789. Nu figurează cu obligații de plată restante la bugetul local.',
         {'category': 'certificat_fiscal_local', 'confidence': 0.93, 'reasoning': 'Certificato di attestazione fiscale emesso dalla direzione tasse locali (bugetul local), non dall\'ANAF.', 'keyIndicators': ['Direcția de taxe și impozite locale', 'bugetul local', 'certificat de atestare fiscală']}),
    ],
    'categories': [
        # ── Contabile / fiscale ──
        {'id': 'fattura', 'label': 'Factură (fattura / RO e-Factura)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"FACTURĂ", serie și număr, furnizor/cumpărător con CUI/CIF, "Baza impozabilă", "TVA", "Total de plată", eventuale indice e-Factura/ANAF',
         'extract': {
             'role': ROLE + ' Analizzi fatture emesse verso enti pubblici (anche nel formato RO e-Factura).',
             'context': 'Dal 2022 le fatture verso la PA (B2G) passano dal sistema RO e-Factura dell\'ANAF (OUG 120/2021, formato UBL/CIUS-RO).\n'
                        'TVA standard 21% (dal 1° agosto 2025; prima 19%), ridotta 11% (prima 9% e 5%). Valuta: lei (RON).\n'
                        'Il furnizor indica CUI/CIF (prefisso "RO" se plătitor de TVA) e numero ONRC (J..).',
             'fields': [('serie', 'string', 'serie della fattura'), ('numeroFattura', 'string', 'numărul facturii', True),
                        ('dataFattura', 'string ISO 8601', 'data emiterii', True)] + FORNITORE + ACQUIRENTE + [
                        ('imponibile', 'number', 'baza impozabilă', True), ('aliquotaIva', 'number', 'cota TVA in percentuale (es. 21)'),
                        ('importoIva', 'number', 'valoarea TVA'), ('totaleDocumento', 'number', 'total de plată', True),
                        ('valuta', 'string', 'valuta (RON se non indicata)'), ('numeroContratto', 'string', 'riferimento al contratto'),
                        ('codiceCpv', 'string', 'codice CPV se presente'), ('idIncarcareEFactura', 'string', 'index/ID di caricamento RO e-Factura'),
                        ('scadenzaPagamento', 'string ISO 8601', 'termen de plată'), ('iban', 'string', 'IBAN del furnizor'),
                        ('descrizioneServizi', 'string', 'descrizione sintetica di beni/servizi')],
             'rules': ['totaleDocumento ≈ imponibile + importoIva (tolleranza 0,01)', 'cota TVA attesa: 21, 11 o 0 (19, 9, 5 per fatture anteriori al 1° agosto 2025); altrimenti segnala in anomalies',
                       'CUI: 2–10 cifre, eventualmente preceduto da "RO"', 'IBAN rumeno: RO + 22 caratteri'],
             'example': ('FACTURĂ seria CN nr. 0042 din 15.03.2025. Furnizor: Construct Nord SRL, CUI RO12345678, Nr. Reg. Com. J40/1234/2015, București. Cumpărător: Primăria Cluj-Napoca, CUI 4305857. Contract nr. 112/2024. Baza impozabilă 10.000,00 lei, TVA 19% 1.900,00 lei, Total de plată 11.900,00 lei. IBAN RO49AAAA1B31007593840000.',
                         {'serie': 'CN', 'numeroFattura': '0042', 'dataFattura': '2025-03-15',
                          'fornitore': {'ragioneSociale': 'Construct Nord SRL', 'cui': 'RO12345678', 'nrRegComert': 'J40/1234/2015', 'indirizzo': 'București'},
                          'acquirente': {'ragioneSociale': 'Primăria Cluj-Napoca', 'cui': '4305857', 'indirizzo': None},
                          'imponibile': 10000.0, 'aliquotaIva': 19, 'importoIva': 1900.0, 'totaleDocumento': 11900.0, 'valuta': 'RON',
                          'numeroContratto': '112/2024', 'iban': 'RO49AAAA1B31007593840000'}),
         }},
        {'id': 'nota_credito', 'label': 'Factură de stornare (nota di credito)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"factură de stornare", "storno", importi negativi, riferimento alla fattura originaria',
         'extract': {
             'role': ROLE, 'context': 'La factură de stornare annulla in tutto o in parte una fattura precedente (importi con segno negativo).',
             'fields': [('numeroDocumento', 'string', 'numero della fattura di storno', True), ('dataDocumento', 'string ISO 8601', 'data', True),
                        ('fatturaRiferimento', 'string', 'serie e numero della fattura stornata', True)] + FORNITORE[:2] + ACQUIRENTE[:2] + [
                        ('imponibile', 'number', 'baza impozabilă (negativa)'), ('importoIva', 'number', 'TVA (negativa)'),
                        ('totaleDocumento', 'number', 'totale (negativo)', True), ('motivo', 'string', 'motivo dello storno')],
             'rules': ['Gli importi di storno sono negativi: mantieni il segno', 'Segnala se manca il riferimento alla fattura originaria'],
         }},
        {'id': 'ordonantare_plata', 'label': 'Ordonanțare de plată / Ordin de plată', 'icon': '💳', 'area': 'contabile_fiscale',
         'indicators': '"ORDONANȚARE DE PLATĂ", "ORDIN DE PLATĂ", "Trezoreria", beneficiar, cod IBAN, clasificația bugetară, "angajament", "lichidare"',
         'extract': {
             'role': ROLE + ' Conosci le fasi della spesa pubblica (angajare, lichidare, ordonanțare, plată — OMFP 1792/2002).',
             'context': 'L\'ordonanțare de plată autorizza il pagamento di una spesa liquidata; l\'ordin de plată è il pagamento disposto tramite Trezoreria/banca.',
             'fields': [('tipoAtto', 'string', '"ordonanțare de plată" o "ordin de plată"', True), ('numero', 'string', 'numero', True),
                        ('data', 'string ISO 8601', 'data', True), ('ordinatore', 'string', 'ente pagatore'),
                        ('beneficiario.ragioneSociale', 'string', 'beneficiarul plății', True), ('beneficiario.cui', 'string', 'CUI/CNP beneficiario'),
                        ('beneficiario.iban', 'string', 'IBAN beneficiario'), ('importo', 'number', 'suma de plată', True),
                        ('clasificatieBugetara', 'string', 'clasificația bugetară / capitolul'), ('documentoGiustificativo', 'string', 'fattura o atto giustificativo'),
                        ('trezoreria', 'string', 'unità di Trezorerie')],
         }},
        {'id': 'ricevuta', 'label': 'Chitanță / Bon fiscal (ricevuta)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"CHITANȚĂ", "Am primit de la", "suma de", "BON FISCAL", casierie'},
        # ── Giuridica / contrattuale ──
        {'id': 'contratto', 'label': 'Contract (contratto / contract de achiziție publică)', 'icon': '📝', 'area': 'giuridica_contrattuale',
         'indicators': '"CONTRACT DE ...", "încheiat între", părțile contractante, obiectul contractului, prețul, durata, "autoritate contractantă", "contractant"',
         'extract': {
             'role': ROLE + ' Analizzi contratti di achiziție publică (Legea 98/2016) e contratti dell\'ente.',
             'context': 'Il contratto di achiziție publică riporta autoritatea contractantă, contractantul, obiectul, prețul (fără/cu TVA), durata, garanția de bună execuție e il riferimento alla procedura (anunț SEAP/SICAP).',
             'fields': [('numeroContratto', 'string', 'numărul contractului', True), ('dataContratto', 'string ISO 8601', 'data semnării', True),
                        ('autoritaContraente.ragioneSociale', 'string', 'autoritatea contractantă', True), ('autoritaContraente.cui', 'string', 'CUI'),
                        ('contraente.ragioneSociale', 'string', 'contractantul / prestatorul', True), ('contraente.cui', 'string', 'CUI'),
                        ('oggetto', 'string', 'obiectul contractului', True), ('valoreSenzaIva', 'number', 'prețul fără TVA'),
                        ('valoreConIva', 'number', 'prețul cu TVA'), ('valuta', 'string', 'valuta'), ('durata', 'string', 'durata / termenul de execuție'),
                        ('dataInizio', 'string ISO 8601', 'data di inizio'), ('dataFine', 'string ISO 8601', 'data di fine'),
                        ('codiceCpv', 'string', 'codice CPV'), ('numeroAnuntSeap', 'string', 'numero anunț/procedura SEAP-SICAP'),
                        ('garanzieBunaExecutie', 'string', 'garanția de bună execuție (importo o %)')],
             'rules': ['valoreConIva ≥ valoreSenzaIva', 'Segnala se mancano le firme delle parti o la data'],
         }},
        {'id': 'act_aditional', 'label': 'Act adițional (atto aggiuntivo)', 'icon': '📝', 'area': 'giuridica_contrattuale',
         'indicators': '"ACT ADIȚIONAL nr. ... la contractul nr. ...", modificarea prețului/duratei, "părțile au convenit"'},
        {'id': 'hotarare', 'label': 'Hotărâre (deliberazione del consiglio / del Governo)', 'icon': '🏛️', 'area': 'giuridica_contrattuale',
         'indicators': '"HOTĂRÂRE nr.", "Consiliul Local", "Consiliul Județean", "Guvernul României", "HOTĂRĂȘTE", "Art. 1", voturi, președinte de ședință, secretar general',
         'extract': {
             'role': ROLE + ' Conosci il Codul administrativ (OUG 57/2019).',
             'context': 'La hotărâre è l\'atto collegiale del consiglio locale/județean (o del Governo). Contiene preambolo ("având în vedere"), articoli dispositivi, voti, firma del presidente di seduta e controfirma del secretar general.',
             'fields': [('numero', 'string', 'numărul hotărârii', True), ('data', 'string ISO 8601', 'data adozione', True),
                        ('organo', 'string', 'es. Consiliul Local al Municipiului X', True), ('oggetto', 'string', '"privind ..." — oggetto', True),
                        ('dispositivo', 'array', 'sintesi degli articoli dispositivi'), ('importi', 'array', 'importi con {valore, valuta, descrizione}'),
                        ('voti', 'string', 'esito del voto (pentru/împotrivă/abțineri)'), ('presidenteSeduta', 'string', 'președinte de ședință'),
                        ('segretarioGenerale', 'string', 'secretar general / contrasemnează'), ('riferimentiNormativi', 'array', 'norme citate')],
         }},
        {'id': 'dispozitie', 'label': 'Dispoziție (atto del sindaco / presidente)', 'icon': '🏛️', 'area': 'giuridica_contrattuale',
         'indicators': '"DISPOZIȚIA nr.", "Primarul", "Președintele Consiliului Județean", "DISPUNE", "Art. 1", "contrasemnează secretar general"',
         'extract': {
             'role': ROLE + ' Conosci il Codul administrativ (OUG 57/2019).',
             'context': 'La dispoziție è l\'atto unilaterale del primar o del președintele consiliului județean; formula "DISPUNE".',
             'fields': [('numero', 'string', 'numărul dispoziției', True), ('data', 'string ISO 8601', 'data', True),
                        ('emittente', 'string', 'primarul / președintele e l\'ente', True), ('oggetto', 'string', '"privind ..."', True),
                        ('dispositivo', 'array', 'sintesi degli articoli'), ('persone', 'array', 'persone nominate o interessate'),
                        ('importi', 'array', 'importi con {valore, valuta, descrizione}'), ('controfirma', 'string', 'secretar general')],
         }},
        {'id': 'ordin_decizie', 'label': 'Ordin / Decizie (ordine o decisione)', 'icon': '🏛️', 'area': 'giuridica_contrattuale',
         'indicators': '"ORDIN nr.", "DECIZIE nr.", ministru, prefect, director general, "emite următorul ordin", "DECIDE"'},
        {'id': 'documentatie_atribuire', 'label': 'Documentație de atribuire (bando / capitolato SEAP-SICAP)', 'icon': '📋', 'area': 'giuridica_contrattuale',
         'indicators': '"Fișa de date a achiziției", "Caiet de sarcini", "Anunț de participare", SEAP/SICAP, cod CPV, "criteriul de atribuire", valoarea estimată'},
        # ── Requisiti e verifiche ──
        {'id': 'certificat_atestare_fiscala', 'label': 'Certificat de atestare fiscală ANAF', 'icon': '✅', 'area': 'requisiti_verifiche',
         'indicators': '"CERTIFICAT DE ATESTARE FISCALĂ", ANAF, "Agenția Națională de Administrare Fiscală", obligații fiscale restante, "bugetul general consolidat"',
         'extract': {
             'role': ROLE + ' Conosci il Codul de procedură fiscală (Legea 207/2015).',
             'context': 'Il certificat de atestare fiscală ANAF attesta gli obblighi verso il bilancio dello Stato. Negli appalti si verifica l\'assenza di debiti scaduti alla data di riferimento (Legea 98/2016, art. 165).',
             'fields': [('numero', 'string', 'numero del certificato', True), ('dataEmissione', 'string ISO 8601', 'data di emissione', True),
                        ('ufficioEmittente', 'string', 'organul fiscal emitent'), ('contribuente.ragioneSociale', 'string', 'contribuabil', True),
                        ('contribuente.cui', 'string', 'CUI', True), ('dataRiferimento', 'string ISO 8601', 'data cui si riferiscono le obbligazioni'),
                        ('obblighiRestanti', 'boolean', 'true se risultano obligații restante'), ('importoRestante', 'number', 'totale obbligazioni scadute'),
                        ('valabilita', 'string', 'periodo di validità se indicato')],
             'rules': ['Se risultano obligații restante > 0 segnalalo in anomalies'],
         }},
        {'id': 'certificat_fiscal_local', 'label': 'Certificat de atestare fiscală locală', 'icon': '✅', 'area': 'requisiti_verifiche',
         'indicators': '"Direcția de taxe și impozite locale", "bugetul local", certificat fiscal, impozite și taxe locale, Primăria'},
        {'id': 'certificat_constatator', 'label': 'Certificat constatator ONRC', 'icon': '🏢', 'area': 'requisiti_verifiche',
         'indicators': '"CERTIFICAT CONSTATATOR", "Oficiul Național al Registrului Comerțului", număr de ordine J.., EUID, CUI, asociați, administratori, coduri CAEN',
         'extract': {
             'role': ROLE + ' Conosci il registro del commercio (Legea 265/2022).',
             'context': 'Il certificat constatator ONRC descrive la società: dati di identificazione, sede, capitale, soci, amministratori, attività CAEN autorizzate, eventuali procedure di insolvenza.',
             'fields': [('numero', 'string', 'numero del certificato'), ('dataEmissione', 'string ISO 8601', 'data di emissione', True),
                        ('ragioneSociale', 'string', 'denumirea', True), ('cui', 'string', 'CUI', True), ('nrRegComert', 'string', 'număr de ordine J..'),
                        ('euid', 'string', 'EUID'), ('formaGiuridica', 'string', 'SRL, SA, ...'), ('sede', 'string', 'sediul social'),
                        ('capitaleSociale', 'number', 'capital social'), ('soci', 'array', 'asociați/acționari'), ('amministratori', 'array', 'administratori'),
                        ('codiciCaen', 'array', 'coduri CAEN (principale e secondari)'), ('procedureInsolvenza', 'string', 'menzioni di insolvență/dizolvare')],
         }},
        {'id': 'cazier_judiciar', 'label': 'Cazier judiciar (casellario giudiziale)', 'icon': '⚖️', 'area': 'requisiti_verifiche',
         'indicators': '"CERTIFICAT DE CAZIER JUDICIAR", Poliția Română, IGPR, "nu este înscris în cazierul judiciar", persoană fizică/juridică',
         'extract': {
             'role': ROLE + ' Conosci la Legea 290/2004 privind cazierul judiciar.',
             'context': 'Il certificato di cazier judiciar (persona fisica o giuridica) attesta l\'assenza o la presenza di condanne; negli appalti verifica i motivi di esclusione (Legea 98/2016, art. 164).',
             'fields': [('numero', 'string', 'numero del certificato'), ('dataEmissione', 'string ISO 8601', 'data di emissione', True),
                        ('tipoSoggetto', 'string', 'persoană fizică o persoană juridică'), ('intestatario', 'string', 'nome / denominazione', True),
                        ('cnpCui', 'string', 'CNP o CUI'), ('esito', 'string', '"nu este înscris" o elenco iscrizioni', True), ('scopo', 'string', 'scopul eliberării'),
                        ('emittente', 'string', 'ufficio di polizia emittente')],
         }},
        {'id': 'cazier_fiscal', 'label': 'Cazier fiscal', 'icon': '⚖️', 'area': 'requisiti_verifiche',
         'indicators': '"CERTIFICAT DE CAZIER FISCAL", ANAF, OG 39/2015, "fapte sancționate de legislația fiscală"'},
        {'id': 'dgue', 'label': 'DUAE (Documentul unic de achiziție european)', 'icon': '🇪🇺', 'area': 'requisiti_verifiche',
         'indicators': '"DUAE", "Documentul unic de achiziție european", operator economic, motive de excludere, criterii de calificare, ESPD',
         'extract': {
             'role': ROLE, 'context': 'Il DUAE (ESPD) è l\'autodichiarazione europea dell\'operatore economico su motivi di esclusione e criteri di selezione.',
             'fields': [('procedura', 'string', 'denumirea procedurii / anunț SEAP', True), ('autoritaContraente', 'string', 'autoritatea contractantă'),
                        ('operatore.ragioneSociale', 'string', 'operatorul economic', True), ('operatore.cui', 'string', 'CUI'),
                        ('rappresentante', 'string', 'reprezentant legal'), ('motiviEsclusione', 'string', 'sintesi delle dichiarazioni sui motivi di esclusione'),
                        ('criteriSelezione', 'string', 'sintesi dei criteri di calificare dichiarati'), ('subappaltatori', 'array', 'subcontractanți'),
                        ('dataFirma', 'string ISO 8601', 'data')],
         }},
        {'id': 'garantie_buna_executie', 'label': 'Garanție de bună execuție / de participare', 'icon': '🛡️', 'area': 'requisiti_verifiche',
         'indicators': '"SCRISOARE DE GARANȚIE BANCARĂ", "INSTRUMENT DE GARANTARE", "garanție de bună execuție", "garanție de participare", poliță de asigurare, beneficiar autoritatea contractantă',
         'extract': {
             'role': ROLE, 'context': 'Le garanzie negli appalti (HG 395/2016) sono emesse da banche o assicuratori a favore dell\'autoritatea contractantă.',
             'fields': [('tipo', 'string', 'bună execuție / participare', True), ('numero', 'string', 'numero dello strumento', True),
                        ('emittente', 'string', 'banca o assicuratore', True), ('ordinante', 'string', 'operatore economico garantito'),
                        ('beneficiario', 'string', 'autoritatea contractantă'), ('importo', 'number', 'importo garantito', True), ('valuta', 'string', 'valuta'),
                        ('contrattoProcedura', 'string', 'contratto o procedura garantiti'), ('dataEmissione', 'string ISO 8601', 'data di emissione'),
                        ('dataScadenza', 'string ISO 8601', 'valabilitate până la')],
         }},
        # ── Tecnica e patrimonio ──
        {'id': 'situatie_lucrari', 'label': 'Situație de lucrări (stato avanzamento lavori)', 'icon': '🏗️', 'area': 'tecnica_patrimonio',
         'indicators': '"SITUAȚIE DE LUCRĂRI", "situație de plată", cantități executate, articole de deviz, diriginte de șantier, valoare cumulată',
         'extract': {
             'role': ROLE + ' Conosci la contabilità dei lavori pubblici.',
             'context': 'La situație de lucrări riepiloga quantità e valori dei lavori eseguiti in un periodo, con verifica del diriginte de șantier.',
             'fields': [('numero', 'string', 'numero della situazione', True), ('periodo', 'string', 'perioada', True),
                        ('contratto', 'string', 'contractul de referință'), ('esecutore', 'string', 'antreprenorul / executantul', True),
                        ('beneficiario', 'string', 'beneficiarul'), ('valorePeriodo', 'number', 'valoarea lucrărilor în perioadă', True),
                        ('valoreCumulata', 'number', 'valoare cumulată'), ('iva', 'number', 'TVA'), ('direttoreLavori', 'string', 'diriginte de șantier'),
                        ('percentualeAvanzamento', 'number', '% avanzamento se indicato')],
         }},
        {'id': 'proces_verbal_receptie', 'label': 'Proces-verbal de recepție (verbale di collaudo/ricezione)', 'icon': '🏗️', 'area': 'tecnica_patrimonio',
         'indicators': '"PROCES-VERBAL DE RECEPȚIE", "la terminarea lucrărilor", "recepție finală", comisia de recepție, "se admite recepția", HG 343/2017',
         'extract': {
             'role': ROLE + ' Conosci il regolamento di recepție delle costruzioni (HG 343/2017).',
             'context': 'Il proces-verbal de recepție certifica la ricezione di lavori (alla fine dei lavori o finale), beni o servizi; riporta la commissione, le osservazioni e la decisione.',
             'fields': [('numero', 'string', 'numero', True), ('data', 'string ISO 8601', 'data', True),
                        ('tipoRecezione', 'string', 'la terminarea lucrărilor / finală / bunuri / servicii', True), ('oggetto', 'string', 'obiectivul / lucrarea', True),
                        ('contratto', 'string', 'contract de referință'), ('esecutore', 'string', 'executant'), ('beneficiario', 'string', 'beneficiar'),
                        ('commissione', 'array', 'membri della comisie'), ('esito', 'string', '"se admite" / "se respinge" / con rezerve', True),
                        ('riserve', 'array', 'observații / remedieri'), ('valore', 'number', 'valoarea lucrărilor recepționate')],
         }},
        {'id': 'autorizatie_construire', 'label': 'Autorizație de construire / Certificat de urbanism', 'icon': '🏠', 'area': 'tecnica_patrimonio',
         'indicators': '"AUTORIZAȚIE DE CONSTRUIRE", "CERTIFICAT DE URBANISM", Legea 50/1991, primar, arhitect-șef, termen de valabilitate, imobil, nr. cadastral',
         'extract': {
             'role': ROLE + ' Conosci la Legea 50/1991 privind autorizarea executării lucrărilor de construcții.',
             'context': 'Il certificat de urbanism informa sul regime dell\'immobile; l\'autorizație de construire consente i lavori ed ha un termine di validità.',
             'fields': [('tipo', 'string', 'autorizație de construire / desființare / certificat de urbanism', True), ('numero', 'string', 'numero', True),
                        ('dataEmissione', 'string ISO 8601', 'data', True), ('emittente', 'string', 'Primăria / Consiliul Județean'),
                        ('titolare', 'string', 'beneficiarul', True), ('immobile', 'string', 'adresa imobilului'), ('numeroCadastrale', 'string', 'nr. cadastral / carte funciară'),
                        ('lavori', 'string', 'descrierea lucrărilor'), ('valabilita', 'string', 'termen de valabilitate'), ('scadenza', 'string ISO 8601', 'data di scadenza')],
         }},
        {'id': 'extras_carte_funciara', 'label': 'Extras de carte funciară (estratto catasto/registro immobiliare)', 'icon': '🗺️', 'area': 'tecnica_patrimonio',
         'indicators': '"EXTRAS DE CARTE FUNCIARĂ", ANCPI, OCPI, "Carte Funciară nr.", nr. cadastral, proprietari, sarcini, "pentru informare"',
         'extract': {
             'role': ROLE + ' Conosci la Legea 7/1996 del cadastrului și publicității imobiliare.',
             'context': 'L\'extras de carte funciară (OCPI/ANCPI) riporta descrizione dell\'immobile (partea A), proprietari (partea B) e gravami (partea C).',
             'fields': [('numeroCarteFunciara', 'string', 'nr. carte funciară', True), ('uat', 'string', 'unitatea administrativ-teritorială', True),
                        ('numeroCadastrale', 'string', 'nr. cadastral / topografic', True), ('dataEmissione', 'string ISO 8601', 'data'),
                        ('ufficio', 'string', 'OCPI / BCPI'), ('descrizioneImmobile', 'string', 'teren / construcții, suprafață'),
                        ('superficieMq', 'number', 'suprafața in mq'), ('proprietari', 'array', 'proprietari con quota'), ('gravami', 'array', 'sarcini (ipoteci, servituți)')],
         }},
        {'id': 'certificat_energetic', 'label': 'Certificat de performanță energetică', 'icon': '⚡', 'area': 'tecnica_patrimonio',
         'indicators': '"CERTIFICAT DE PERFORMANȚĂ ENERGETICĂ", clasa energetică A+…G, auditor energetic, consum specific kWh/m²an, Legea 372/2005'},
        # ── Anagrafica / dichiarazioni ──
        {'id': 'documento_identita', 'label': 'Carte de identitate / Pașaport (documento d\'identità)', 'icon': '🪪', 'area': 'anagrafica',
         'indicators': '"CARTE DE IDENTITATE", "ROMÂNIA", CNP, seria și numărul, "valabilitate", "PAȘAPORT", "emisă de SPCLEP"',
         'extract': {
             'role': ROLE, 'context': 'Carta d\'identità rumena (seria + numero, CNP a 13 cifre, emisă de SPCLEP) o passaporto.',
             'fields': [('tipoDocumento', 'string', 'carte de identitate / carte electronică de identitate / pașaport', True), ('serieNumero', 'string', 'seria și numărul', True),
                        ('cognome', 'string', 'nume', True), ('nome', 'string', 'prenume', True), ('cnp', 'string', 'CNP (13 cifre)'),
                        ('dataNascita', 'string ISO 8601', 'data nașterii'), ('luogoNascita', 'string', 'locul nașterii'), ('indirizzo', 'string', 'domiciliu'),
                        ('emittente', 'string', 'emisă de'), ('dataRilascio', 'string ISO 8601', 'data eliberării'), ('dataScadenza', 'string ISO 8601', 'valabilă până la', True)],
             'rules': ['CNP: 13 cifre; la prima cifra e le successive sei codificano sesso e data di nascita: segnala incoerenze con dataNascita', 'Segnala se il documento è scaduto rispetto alla data odierna'],
         }},
        {'id': 'declaratie_proprie_raspundere', 'label': 'Declarație pe proprie răspundere (autodichiarazione)', 'icon': '✍️', 'area': 'anagrafica',
         'indicators': '"DECLARAȚIE PE PROPRIE RĂSPUNDERE", "Subsemnatul/Subsemnata", "declar pe propria răspundere", "cunoscând prevederile art. 326 Cod penal privind falsul în declarații"',
         'extract': {
             'role': ROLE, 'context': 'Dichiarazione sotto la propria responsabilità (falso în declarații: art. 326 Codul penal), spesso usata negli appalti (es. art. 59–60 Legea 98/2016, conflitto di interessi).',
             'fields': [('dichiarante', 'string', 'subsemnatul', True), ('cnp', 'string', 'CNP'), ('qualita', 'string', 'calitatea (es. administrator al ...)'),
                        ('societa', 'string', 'società rappresentata'), ('cui', 'string', 'CUI della società'), ('oggetto', 'string', 'cosa si dichiara', True),
                        ('riferimentiNormativi', 'array', 'articoli citati'), ('data', 'string ISO 8601', 'data'), ('firmata', 'boolean', 'presenza della firma')],
         }},
        {'id': 'certificat_stare_civila', 'label': 'Certificat de stare civilă (nascita / matrimonio)', 'icon': '👥', 'area': 'anagrafica',
         'indicators': '"CERTIFICAT DE NAȘTERE", "CERTIFICAT DE CĂSĂTORIE", "CERTIFICAT DE DECES", ofițer de stare civilă'},
        # ── GDPR / sicurezza ──
        {'id': 'dpa_accordo_trattamento', 'label': 'Acord de prelucrare a datelor (DPA, art. 28 GDPR)', 'icon': '🔐', 'area': 'gdpr',
         'indicators': '"acord privind prelucrarea datelor", "persoană împuternicită", operator, art. 28 GDPR, Regulamentul (UE) 2016/679, Legea 190/2018'},
        {'id': 'dpia_gdpr', 'label': 'Evaluarea impactului asupra protecției datelor (DPIA)', 'icon': '🔐', 'area': 'gdpr',
         'indicators': '"evaluarea impactului asupra protecției datelor", DPIA, art. 35 GDPR, ANSPDCP, riscuri, măsuri'},
        {'id': 'policy_sicurezza', 'label': 'Politică de securitate (policy di sicurezza / NIS2)', 'icon': '🛡️', 'area': 'sicurezza_nis2',
         'indicators': '"politica de securitate a informației", procedură, NIS2, OUG 155/2024, DNSC, versiune, aprobat'},
        {'id': 'incident_report', 'label': 'Raport de incident de securitate', 'icon': '🚨', 'area': 'sicurezza_nis2',
         'indicators': '"raport de incident", "incident de securitate cibernetică", notificare DNSC, sisteme afectate, impact, măsuri de remediere'},
        {'id': 'certificazione_iso', 'label': 'Certificat ISO (conformità)', 'icon': '🏅', 'area': 'sicurezza_nis2',
         'indicators': '"CERTIFICAT", ISO 9001 / 14001 / 45001 / 27001, organism de certificare, domeniu de aplicare, valabil până la',
         'extract': {
             'role': ROLE, 'context': 'Certificato di conformità a una norma ISO emesso da un organismo di certificare accreditato (es. RENAR).',
             'fields': [('norma', 'string', 'es. ISO 9001:2015', True), ('numeroCertificato', 'string', 'numero', True), ('ente', 'string', 'organismul de certificare', True),
                        ('organizzazione', 'string', 'organizzazione certificata', True), ('perimetro', 'string', 'domeniu de aplicare'),
                        ('dataEmissione', 'string ISO 8601', 'data emiterii'), ('dataScadenza', 'string ISO 8601', 'valabil până la', True), ('accreditamento', 'string', 'es. RENAR')],
         }},
        # ── Generici ──
        {'id': 'report', 'label': 'Raport (relazione / rendiconto)', 'icon': '📊', 'area': 'generici',
         'indicators': '"RAPORT", "raport de activitate", "notă de fundamentare", "referat de aprobare", perioada, autor'},
        {'id': 'certificato', 'label': 'Certificat / Adeverință (certificato generico)', 'icon': '📜', 'area': 'generici',
         'indicators': '"ADEVERINȚĂ", "se adeverește", "CERTIFICAT", "prin prezenta se certifică" — solo se nessuna categoria specifica corrisponde'},
        {'id': 'corrispondenza', 'label': 'Adresă / Scrisoare (corrispondenza)', 'icon': '✉️', 'area': 'generici',
         'indicators': '"Către", "Stimate domn", "ADRESĂ nr.", număr de înregistrare, "Ca urmare a", mittente/destinatario'},
        {'id': 'modulo', 'label': 'Cerere / Formular (modulo)', 'icon': '📄', 'area': 'generici',
         'indicators': '"CERERE", "FORMULAR", "Subsemnatul ... vă rog să", campi da compilare, caselle'},
        {'id': 'altro', 'label': 'Altro', 'icon': '📁', 'area': 'generici',
         'indicators': 'il documento non rientra in nessuna categoria precedente'},
    ],
}
