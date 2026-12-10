"""Pack es-ES — pubblica amministrazione e contratación pública in Spagna."""

ROLE = 'Sei un esperto di documenti della pubblica amministrazione spagnola e di contratación del sector público.'

EMISOR = [
    ('emittente.ragioneSociale', 'string', 'razón social / nombre del emisor', True),
    ('emittente.nif', 'string', 'NIF del emisor (eventuale prefisso ES)', True),
    ('emittente.indirizzo', 'string', 'domicilio'),
]
RECEPTOR = [
    ('destinatario.ragioneSociale', 'string', 'destinatario (es. ente público)', True),
    ('destinatario.nif', 'string', 'NIF del destinatario'),
    ('destinatario.indirizzo', 'string', 'domicilio'),
]

ES = {
    'locale': 'es-ES',
    'name': 'PA España',
    'country': 'Spagna',
    'lang': 'spagnolo',
    'currency': 'EUR',
    'paContext': (
        "Sei un esperto della pubblica amministrazione spagnola, specializzato nell'analisi di documenti ufficiali in lingua spagnola: "
        "facturas (Facturae tramite FACe), documentos contables e órdenes de pago, contratos administrativos (LCSP), resoluciones y decretos "
        "de Alcaldía, acuerdos de Pleno y Junta de Gobierno, certificados AEAT y Seguridad Social, DEUC, ROLECE, certificaciones de obra, "
        "actas de recepción, licencias urbanísticas, notas simples registrales y certificaciones catastrales.\n\n"
        "Conosci a fondo la struttura di ogni tipologia documentale e sai identificare:\n"
        "- I campi chiave per la validazione (NIF/CIF, DNI/NIE, importi in euro, date, codici DIR3, codice CPV, número de expediente)\n"
        "- Le relazioni tra documenti diversi per crosscheck (es. NIF factura = NIF adjudicatario, certificados AEAT/TGSS vigenti alla data "
        "di aggiudicazione, importe factura ≤ precio del contrato)\n"
        "- I riferimenti normativi applicabili (Ley 9/2017 de Contratos del Sector Público, RD 1098/2001 RGLCAP, Ley 25/2013 factura "
        "electrónica, Ley 37/1992 IVA, RD 1619/2012 facturación, Ley 39/2015 e Ley 40/2015, Ley 7/1985 LBRL, RD 311/2022 ENS)\n\n"
        "Rispondi in italiano; i valori estratti restano in spagnolo."
    ),
    'classifyRole': (
        "Sei un esperto classificatore di documenti della pubblica amministrazione spagnola.\n"
        "Conosci la terminologia e le formule fisse degli atti amministrativi, contabili e della contratación pública in lingua spagnola."
    ),
    'classifyContext': (
        "I documenti della PA spagnola sono disciplinati da:\n"
        "- Ley 9/2017 de Contratos del Sector Público (LCSP) e RD 1098/2001 (RGLCAP)\n"
        "- Ley 39/2015 (procedimiento administrativo común) e Ley 40/2015 (régimen jurídico del sector público)\n"
        "- Ley 7/1985 Reguladora de las Bases del Régimen Local (Pleno, Junta de Gobierno Local, Alcaldía)\n"
        "- Ley 25/2013 (factura electrónica, FACe) e RD 1619/2012 (obligaciones de facturación)\n\n"
        "Nelle comunità autonome bilingui alcuni documenti possono essere in catalano, galiziano o basco: classificali comunque per tipo di atto."
    ),
    'classifyRules': [
        'Distingui "resolucion" (atto unipersonale: Decreto o Resolución de Alcaldía/Presidencia, "RESUELVO", "DISPONGO") da "acuerdo_organo_colegiado" (Pleno, Junta de Gobierno Local, "ACUERDA", certificación del Secretario)',
        'Distingui "certificado_aeat" (Agencia Tributaria, obligaciones tributarias) da "certificado_seguridad_social" (TGSS, obligaciones con la Seguridad Social)',
        '"pliegos_licitacion" comprende PCAP, PPT e anuncio de licitación nella Plataforma de Contratación del Sector Público; un contrato firmado è "contratto"',
        'Distingui "certificacion_obra" (relación valorada mensual) da "acta_recepcion" (recepción de la obra/servicio)',
        'Una "factura rectificativa" è "nota_credito", non "fattura"',
        'Distingui "nota_simple_registral" (Registro de la Propiedad: titularidad y cargas) da "certificacion_catastral" (Catastro: referencia catastral, valor catastral)',
    ],
    'classifyExamples': [
        ('Factura', 'FACTURA Nº 2025/0118. Fecha: 15/03/2025. Emisor: Construcciones Levante S.L., NIF B12345678. Destinatario: Ayuntamiento de Valencia, NIF P4625200C. Oficina contable L01462508. Base imponible 10.000,00 €, IVA 21% 2.100,00 €, Total factura 12.100,00 €.',
         {'category': 'fattura', 'confidence': 0.97, 'reasoning': 'Intestazione "FACTURA", emisor e destinatario con NIF, codice DIR3, base imponible, IVA e totale.', 'keyIndicators': ['FACTURA', 'NIF', 'Oficina contable (DIR3)', 'Base imponible', 'IVA 21%']}),
        ('Decreto de Alcaldía', 'AYUNTAMIENTO DE SEGOVIA. DECRETO DE ALCALDÍA Nº 1234/2025. Visto el expediente de contratación..., en uso de las atribuciones conferidas por el artículo 21 de la Ley 7/1985, RESUELVO: PRIMERO.- Adjudicar el contrato de...',
         {'category': 'resolucion', 'confidence': 0.95, 'reasoning': 'Atto del sindaco (Decreto de Alcaldía) con formula "RESUELVO" e riferimento all\'art. 21 LBRL.', 'keyIndicators': ['DECRETO DE ALCALDÍA', 'RESUELVO', 'art. 21 Ley 7/1985']}),
        ('CASO NEGATIVO (AEAT vs Seguridad Social)', 'TESORERÍA GENERAL DE LA SEGURIDAD SOCIAL. CERTIFICADO DE ESTAR AL CORRIENTE EN LAS OBLIGACIONES DE SEGURIDAD SOCIAL. Razón social: Alfa S.A. CCC 28/1234567/89. Se encuentra al corriente de sus obligaciones.',
         {'category': 'certificado_seguridad_social', 'confidence': 0.95, 'reasoning': 'Certificato della Tesorería General de la Seguridad Social, non dell\'Agencia Tributaria.', 'keyIndicators': ['Tesorería General de la Seguridad Social', 'al corriente', 'CCC']}),
    ],
    'categories': [
        # ── Contabile / fiscale ──
        {'id': 'fattura', 'label': 'Factura (fattura / Facturae)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"FACTURA", número y serie, emisor/destinatario con NIF, "Base imponible", "IVA", "Total factura", codici DIR3 (oficina contable, órgano gestor, unidad tramitadora), FACe',
         'extract': {
             'role': ROLE + ' Analizzi fatture emesse verso enti pubblici (Facturae/FACe).',
             'context': 'Le fatture verso la PA si presentano in formato Facturae tramite FACe (Ley 25/2013) con i codici DIR3 dell\'ente.\n'
                        'IVA generale 21%, ridotte 10% e 4%; nelle Canarie IGIC, a Ceuta e Melilla IPSI. Possibile ritenuta IRPF per professionisti.',
             'fields': [('serie', 'string', 'serie'), ('numeroFattura', 'string', 'número de factura', True), ('dataFattura', 'string ISO 8601', 'fecha de expedición', True)]
                       + EMISOR + RECEPTOR + [
                        ('dir3.oficinaContable', 'string', 'código DIR3 oficina contable'), ('dir3.organoGestor', 'string', 'código DIR3 órgano gestor'),
                        ('dir3.unidadTramitadora', 'string', 'código DIR3 unidad tramitadora'), ('imponibile', 'number', 'base imponible', True),
                        ('aliquotaIva', 'number', 'tipo IVA in percentuale (es. 21)'), ('importoIva', 'number', 'cuota IVA'),
                        ('ritenutaIrpf', 'number', 'retención IRPF (importo)'), ('totaleDocumento', 'number', 'total factura', True),
                        ('numeroExpediente', 'string', 'número de expediente / contrato'), ('codiceCpv', 'string', 'codice CPV se presente'),
                        ('scadenzaPagamento', 'string ISO 8601', 'vencimiento'), ('iban', 'string', 'IBAN'), ('descrizioneServizi', 'string', 'concepto')],
             'rules': ['totaleDocumento ≈ imponibile + importoIva − ritenutaIrpf (tolleranza 0,01)', 'tipo IVA atteso 21, 10, 4 o 0 (salvo IGIC/IPSI): altrimenti segnala in anomalies',
                       'NIF società: lettera + 7 cifre + carattere di controllo', 'Per fatture alla PA i tre codici DIR3 sono obbligatori: segnala se mancano'],
             'example': ('FACTURA Nº 2025/0118 de 15/03/2025. Construcciones Levante S.L., NIF B12345678, C/ Colón 1, Valencia. Cliente: Ayuntamiento de Valencia, NIF P4625200C. Oficina contable L01462508, Órgano gestor L01462508, Unidad tramitadora L01462508. Expediente 45/2024. Base imponible 10.000,00 €, IVA 21% 2.100,00 €, Total 12.100,00 €. IBAN ES9121000418450200051332.',
                         {'serie': None, 'numeroFattura': '2025/0118', 'dataFattura': '2025-03-15',
                          'emittente': {'ragioneSociale': 'Construcciones Levante S.L.', 'nif': 'B12345678', 'indirizzo': 'C/ Colón 1, Valencia'},
                          'destinatario': {'ragioneSociale': 'Ayuntamiento de Valencia', 'nif': 'P4625200C', 'indirizzo': None},
                          'dir3': {'oficinaContable': 'L01462508', 'organoGestor': 'L01462508', 'unidadTramitadora': 'L01462508'},
                          'imponibile': 10000.0, 'aliquotaIva': 21, 'importoIva': 2100.0, 'ritenutaIrpf': None, 'totaleDocumento': 12100.0,
                          'numeroExpediente': '45/2024', 'iban': 'ES9121000418450200051332'}),
         }},
        {'id': 'nota_credito', 'label': 'Factura rectificativa (nota di credito)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"FACTURA RECTIFICATIVA", "rectifica la factura nº", art. 15 RD 1619/2012, importi negativi o differenze',
         'extract': {
             'role': ROLE, 'context': 'La factura rectificativa (art. 15 RD 1619/2012) corregge una fattura precedente: indica la fattura rettificata e il motivo.',
             'fields': [('numeroDocumento', 'string', 'número', True), ('dataDocumento', 'string ISO 8601', 'fecha', True),
                        ('fatturaRettificata', 'string', 'número de la factura rectificada', True)] + EMISOR[:2] + RECEPTOR[:2] + [
                        ('imponibile', 'number', 'base imponible rettificata'), ('importoIva', 'number', 'cuota IVA'), ('totaleDocumento', 'number', 'total', True),
                        ('motivo', 'string', 'motivo de la rectificación')],
         }},
        {'id': 'documento_contable', 'label': 'Documento contable / Orden de pago', 'icon': '💳', 'area': 'contabile_fiscale',
         'indicators': '"DOCUMENTO CONTABLE", fases A, D, O, P, "ADO", "ORDEN DE PAGO", "MANDAMIENTO DE PAGO", aplicación presupuestaria, tercero, Intervención, Tesorería',
         'extract': {
             'role': ROLE + ' Conosci le fasi della spesa (autorización A, disposición D, reconocimiento de la obligación O, ordenación del pago P).',
             'context': 'Il documento contable registra una o più fasi della spesa sull\'aplicación presupuestaria; l\'orden/mandamiento de pago dispone il pagamento al tercero.',
             'fields': [('fase', 'string', 'A / D / O / P / AD / ADO ...', True), ('numeroOperacion', 'string', 'número de operación / documento', True),
                        ('data', 'string ISO 8601', 'fecha', True), ('ente', 'string', 'entidad'), ('applicazioneBilancio', 'string', 'aplicación presupuestaria'),
                        ('terzo.ragioneSociale', 'string', 'tercero / acreedor', True), ('terzo.nif', 'string', 'NIF'), ('terzo.iban', 'string', 'IBAN'),
                        ('importo', 'number', 'importe', True), ('documentoGiustificativo', 'string', 'factura o justificante'), ('esercizio', 'string', 'ejercicio')],
         }},
        {'id': 'modelo_tributario', 'label': 'Modelo tributario AEAT (es. 303, 111)', 'icon': '🧮', 'area': 'contabile_fiscale',
         'indicators': '"Modelo 303", "Modelo 111", "Modelo 190", "Modelo 347", Agencia Tributaria, autoliquidación, periodo, ejercicio, NIF'},
        {'id': 'ricevuta', 'label': 'Recibo / Justificante de pago (ricevuta)', 'icon': '🧾', 'area': 'contabile_fiscale',
         'indicators': '"RECIBO", "JUSTIFICANTE DE PAGO", "Carta de pago", "he recibido de", importe, concepto'},
        # ── Giuridica / contrattuale ──
        {'id': 'contratto', 'label': 'Contrato (contratto / contrato administrativo)', 'icon': '📝', 'area': 'giuridica_contrattuale',
         'indicators': '"CONTRATO DE ...", "REUNIDOS", "INTERVIENEN", "EXPONEN", "CLÁUSULAS", adjudicatario, precio, plazo de ejecución, expediente, LCSP',
         'extract': {
             'role': ROLE + ' Analizzi contratti amministrativi (Ley 9/2017 LCSP).',
             'context': 'Il contratto amministrativo formalizza l\'aggiudicazione: órgano de contratación, adjudicatario, objeto, precio (sin/con IVA), plazo, garantía definitiva (art. 107 LCSP, di norma 5%).',
             'fields': [('numeroExpediente', 'string', 'número de expediente', True), ('dataContratto', 'string ISO 8601', 'fecha de formalización', True),
                        ('organoContrattazione', 'string', 'órgano de contratación / entidad', True), ('aggiudicatario.ragioneSociale', 'string', 'adjudicatario', True),
                        ('aggiudicatario.nif', 'string', 'NIF'), ('rappresentante', 'string', 'representante del adjudicatario'),
                        ('oggetto', 'string', 'objeto del contrato', True), ('tipoContratto', 'string', 'obras / servicios / suministros / concesión'),
                        ('valoreSenzaIva', 'number', 'precio sin IVA'), ('valoreConIva', 'number', 'precio con IVA'), ('durata', 'string', 'plazo de ejecución'),
                        ('dataInizio', 'string ISO 8601', 'inicio'), ('dataFine', 'string ISO 8601', 'fin'), ('codiceCpv', 'string', 'CPV'),
                        ('garanziaDefinitiva', 'number', 'importe garantía definitiva')],
             'rules': ['valoreConIva ≥ valoreSenzaIva', 'Garantía definitiva tipica: 5% del precio sin IVA; segnala scostamenti evidenti'],
         }},
        {'id': 'resolucion', 'label': 'Resolución / Decreto de Alcaldía (atto monocratico)', 'icon': '🏛️', 'area': 'giuridica_contrattuale',
         'indicators': '"RESOLUCIÓN", "DECRETO DE ALCALDÍA", "DECRETO DE PRESIDENCIA", "RESUELVO", "DISPONGO", "HE RESUELTO", número y fecha, firma del órgano',
         'extract': {
             'role': ROLE + ' Conosci la Ley 39/2015 e la Ley 7/1985.',
             'context': 'Atto di un organo unipersonale (Alcalde, Presidente, Consejero, Director General). Struttura: antecedentes/fundamentos, "RESUELVO", punti dispositivi, pie de recursos.',
             'fields': [('numero', 'string', 'número de resolución/decreto', True), ('data', 'string ISO 8601', 'fecha', True),
                        ('organo', 'string', 'órgano que resuelve', True), ('oggetto', 'string', 'asunto', True), ('numeroExpediente', 'string', 'expediente'),
                        ('dispositivo', 'array', 'sintesi dei punti dispositivi'), ('importi', 'array', 'importi con {valore, valuta, descrizione}'),
                        ('ricorsi', 'string', 'recursos procedentes (pie de recursos)'), ('riferimentiNormativi', 'array', 'norme citate')],
         }},
        {'id': 'acuerdo_organo_colegiado', 'label': 'Acuerdo de Pleno / Junta de Gobierno (deliberazione)', 'icon': '🏛️', 'area': 'giuridica_contrattuale',
         'indicators': '"ACUERDO", "PLENO", "JUNTA DE GOBIERNO LOCAL", "ACUERDA", "CERTIFICO", Secretario, sesión ordinaria/extraordinaria, votación',
         'extract': {
             'role': ROLE + ' Conosci la Ley 7/1985 (LBRL) e il ROF.',
             'context': 'L\'acuerdo dell\'organo collegiale è spesso certificato dal Secretario ("CERTIFICO: que el Pleno, en sesión ... ACORDÓ").',
             'fields': [('organo', 'string', 'Pleno / Junta de Gobierno Local / Consejo', True), ('dataSeduta', 'string ISO 8601', 'fecha de la sesión', True),
                        ('tipoSeduta', 'string', 'ordinaria / extraordinaria'), ('oggetto', 'string', 'asunto', True), ('dispositivo', 'array', 'acuerdos adoptados'),
                        ('votazione', 'string', 'esito della votazione'), ('segretario', 'string', 'Secretario que certifica'), ('importi', 'array', 'importi con {valore, valuta, descrizione}')],
         }},
        {'id': 'pliegos_licitacion', 'label': 'Pliegos / Anuncio de licitación (bando e capitolati)', 'icon': '📋', 'area': 'giuridica_contrattuale',
         'indicators': '"PLIEGO DE CLÁUSULAS ADMINISTRATIVAS PARTICULARES", "PLIEGO DE PRESCRIPCIONES TÉCNICAS", "ANUNCIO DE LICITACIÓN", Plataforma de Contratación del Sector Público, presupuesto base de licitación, criterios de adjudicación, CPV'},
        {'id': 'acta_mesa_contratacion', 'label': 'Acta de la Mesa de Contratación', 'icon': '📋', 'area': 'giuridica_contrattuale',
         'indicators': '"ACTA DE LA MESA DE CONTRATACIÓN", apertura de sobres, valoración de ofertas, propuesta de adjudicación, vocales, secretario de la mesa'},
        # ── Requisiti e verifiche ──
        {'id': 'certificado_aeat', 'label': 'Certificado AEAT (obligaciones tributarias)', 'icon': '✅', 'area': 'requisiti_verifiche',
         'indicators': '"Agencia Tributaria", "CERTIFICADO", "está al corriente de sus obligaciones tributarias", "a efectos de contratar con el Sector Público", CSV, NIF',
         'extract': {
             'role': ROLE + ' Conosci l\'art. 13 RGLCAP e l\'art. 71 LCSP.',
             'context': 'Il certificato dell\'Agencia Tributaria attesta di essere al corriente con gli obblighi tributari; valido di norma 6 mesi; verificabile con il CSV.',
             'fields': [('numero', 'string', 'número de referencia'), ('dataEmissione', 'string ISO 8601', 'fecha de expedición', True),
                        ('intestatario.ragioneSociale', 'string', 'titular', True), ('intestatario.nif', 'string', 'NIF', True),
                        ('esito', 'string', '"positivo" (al corriente) / "negativo"', True), ('finalita', 'string', 'finalidad (es. contratar con el Sector Público)'),
                        ('csv', 'string', 'Código Seguro de Verificación'), ('validita', 'string', 'validez indicata')],
             'rules': ['Segnala se l\'esito è negativo o se il certificato ha più di 6 mesi rispetto alla data del documento collegato'],
         }},
        {'id': 'certificado_seguridad_social', 'label': 'Certificado TGSS (Seguridad Social)', 'icon': '✅', 'area': 'requisiti_verifiche',
         'indicators': '"Tesorería General de la Seguridad Social", "al corriente en sus obligaciones", CCC, NIF, "a efectos de contratación"',
         'extract': {
             'role': ROLE + ' Conosci l\'art. 14 RGLCAP.',
             'context': 'Il certificato della TGSS attesta di essere al corriente con le contribuzioni della Seguridad Social.',
             'fields': [('dataEmissione', 'string ISO 8601', 'fecha', True), ('intestatario.ragioneSociale', 'string', 'razón social', True),
                        ('intestatario.nif', 'string', 'NIF', True), ('ccc', 'string', 'código cuenta de cotización'), ('esito', 'string', 'al corriente / no al corriente', True),
                        ('csv', 'string', 'CSV'), ('finalita', 'string', 'finalidad')],
         }},
        {'id': 'dgue', 'label': 'DEUC (Documento europeo único de contratación)', 'icon': '🇪🇺', 'area': 'requisiti_verifiche',
         'indicators': '"DEUC", "Documento Europeo Único de Contratación", operador económico, motivos de exclusión, criterios de selección, ESPD',
         'extract': {
             'role': ROLE, 'context': 'Il DEUC (ESPD) è l\'autodichiarazione europea dell\'operatore economico su motivi di esclusione e criteri di selezione (art. 141 LCSP).',
             'fields': [('procedura', 'string', 'procedimiento / expediente', True), ('organoContrattazione', 'string', 'poder adjudicador'),
                        ('operatore.ragioneSociale', 'string', 'operador económico', True), ('operatore.nif', 'string', 'NIF'), ('rappresentante', 'string', 'representante'),
                        ('motiviEsclusione', 'string', 'sintesi motivos de exclusión'), ('criteriSelezione', 'string', 'sintesi criterios de selección'),
                        ('subappaltatori', 'array', 'subcontratistas'), ('dataFirma', 'string ISO 8601', 'fecha')],
         }},
        {'id': 'certificado_rolece', 'label': 'Certificado ROLECE / Clasificación empresarial', 'icon': '🏢', 'area': 'requisiti_verifiche',
         'indicators': '"Registro Oficial de Licitadores y Empresas Clasificadas del Sector Público", ROLECE, "clasificación", grupo, subgrupo, categoría, inscripción',
         'extract': {
             'role': ROLE + ' Conosci l\'art. 337 LCSP e la clasificación (art. 77 LCSP).',
             'context': 'Il certificato ROLECE attesta i dati registrati del licitador (capacità, rappresentanza, assenza di divieti) e l\'eventuale clasificación per gruppi/sottogruppi.',
             'fields': [('dataEmissione', 'string ISO 8601', 'fecha', True), ('ragioneSociale', 'string', 'empresa', True), ('nif', 'string', 'NIF', True),
                        ('numeroIscrizione', 'string', 'número de inscripción'), ('classificazioni', 'array', 'clasificaciones con {grupo, subgrupo, categoría, vigencia}'),
                        ('rappresentanti', 'array', 'apoderados'), ('oggettoSociale', 'string', 'objeto social'), ('scadenza', 'string ISO 8601', 'vigencia')],
         }},
        {'id': 'garantia', 'label': 'Garantía (aval / seguro de caución)', 'icon': '🛡️', 'area': 'requisiti_verifiche',
         'indicators': '"AVAL", "SEGURO DE CAUCIÓN", "garantía definitiva", "garantía provisional", Caja General de Depósitos, entidad avalista, importe',
         'extract': {
             'role': ROLE, 'context': 'Garanzie negli appalti (art. 106–108 LCSP): aval bancario o seguro de caución a favore dell\'ente, spesso depositate in Caja General de Depósitos.',
             'fields': [('tipo', 'string', 'definitiva / provisional / complementaria', True), ('forma', 'string', 'aval / seguro de caución / efectivo'),
                        ('numero', 'string', 'número / registro especial de avales', True), ('entitaGarante', 'string', 'entidad avalista / aseguradora', True),
                        ('garantito', 'string', 'empresa avalada'), ('beneficiario', 'string', 'ente beneficiario'), ('importo', 'number', 'importe', True),
                        ('expediente', 'string', 'expediente / contrato'), ('dataEmissione', 'string ISO 8601', 'fecha')],
         }},
        # ── Tecnica e patrimonio ──
        {'id': 'certificacion_obra', 'label': 'Certificación de obra (stato avanzamento lavori)', 'icon': '🏗️', 'area': 'tecnica_patrimonio',
         'indicators': '"CERTIFICACIÓN Nº", "relación valorada", "obra ejecutada", "a origen", director facultativo, contratista, mes',
         'extract': {
             'role': ROLE + ' Conosci l\'art. 240 LCSP (abonos a cuenta).',
             'context': 'La certificación de obra mensile valorizza l\'opera eseguita (a origen e nel periodo) e dà diritto ai pagamenti a cuenta.',
             'fields': [('numero', 'string', 'número de certificación', True), ('periodo', 'string', 'mes / periodo', True), ('obra', 'string', 'denominación de la obra'),
                        ('contratista', 'string', 'contratista', True), ('importePeriodo', 'number', 'importe de la certificación', True),
                        ('importeOrigen', 'number', 'importe a origen'), ('iva', 'number', 'IVA'), ('direttoreLavori', 'string', 'director facultativo'),
                        ('percentualeAvanzamento', 'number', '% ejecutado se indicato')],
         }},
        {'id': 'acta_recepcion', 'label': 'Acta de recepción (verbale di collaudo/ricezione)', 'icon': '🏗️', 'area': 'tecnica_patrimonio',
         'indicators': '"ACTA DE RECEPCIÓN", "se da por recibida", "acta de comprobación del replanteo", representante de la Administración, director facultativo, plazo de garantía',
         'extract': {
             'role': ROLE + ' Conosci gli art. 210 e 243 LCSP.',
             'context': 'L\'acta de recepción formalizza la ricezione dell\'opera/servizio e fa decorrere il plazo de garantía.',
             'fields': [('data', 'string ISO 8601', 'fecha', True), ('oggetto', 'string', 'obra / servicio', True), ('expediente', 'string', 'expediente'),
                        ('contratista', 'string', 'contratista'), ('presenti', 'array', 'asistentes (representante Administración, director, contratista, Intervención)'),
                        ('esito', 'string', 'recibida / no recibida / con observaciones', True), ('osservazioni', 'array', 'deficiencias u observaciones'),
                        ('plazoGarantia', 'string', 'plazo de garantía')],
         }},
        {'id': 'licencia_urbanistica', 'label': 'Licencia urbanística / de obras', 'icon': '🏠', 'area': 'tecnica_patrimonio',
         'indicators': '"LICENCIA DE OBRAS", "LICENCIA URBANÍSTICA", "declaración responsable de obras", Ayuntamiento, referencia catastral, plazo de inicio/ejecución'},
        {'id': 'nota_simple_registral', 'label': 'Nota simple registral (Registro de la Propiedad)', 'icon': '🗺️', 'area': 'tecnica_patrimonio',
         'indicators': '"NOTA SIMPLE INFORMATIVA", "Registro de la Propiedad", finca, IDUFIR/CRU, titularidad, cargas, tomo/libro/folio',
         'extract': {
             'role': ROLE, 'context': 'La nota simple del Registro de la Propiedad descrive la finca, i titolari e le cargas (ipoteche, servitù, embargos).',
             'fields': [('registro', 'string', 'Registro de la Propiedad de ...', True), ('finca', 'string', 'número de finca', True), ('idufir', 'string', 'IDUFIR / CRU'),
                        ('descrizione', 'string', 'descripción de la finca'), ('superficieMq', 'number', 'superficie m²'), ('riferimentoCatastale', 'string', 'referencia catastral'),
                        ('titolari', 'array', 'titulares con {nombre, nif, porcentaje, título}'), ('gravami', 'array', 'cargas'), ('dataEmissione', 'string ISO 8601', 'fecha')],
         }},
        {'id': 'certificacion_catastral', 'label': 'Certificación catastral', 'icon': '🗺️', 'area': 'tecnica_patrimonio',
         'indicators': '"CERTIFICACIÓN CATASTRAL", "Dirección General del Catastro", referencia catastral (20 caracteres), valor catastral, uso, superficie'},
        {'id': 'certificado_eficiencia_energetica', 'label': 'Certificado de eficiencia energética', 'icon': '⚡', 'area': 'tecnica_patrimonio',
         'indicators': '"CERTIFICADO DE EFICIENCIA ENERGÉTICA", calificación energética A–G, kWh/m² año, kg CO2/m² año, técnico certificador, RD 390/2021'},
        # ── Anagrafica / dichiarazioni ──
        {'id': 'documento_identita', 'label': 'DNI / NIE / Pasaporte (documento d\'identità)', 'icon': '🪪', 'area': 'anagrafica',
         'indicators': '"DOCUMENTO NACIONAL DE IDENTIDAD", "REINO DE ESPAÑA", DNI, NIE, "PASAPORTE", número de soporte, validez',
         'extract': {
             'role': ROLE, 'context': 'DNI spagnolo (8 cifre + lettera), NIE per stranieri (X/Y/Z + 7 cifre + lettera), passaporto.',
             'fields': [('tipoDocumento', 'string', 'DNI / NIE / pasaporte / TIE', True), ('numero', 'string', 'número DNI/NIE/pasaporte', True),
                        ('numeroSoporte', 'string', 'número de soporte'), ('cognomi', 'string', 'apellidos', True), ('nome', 'string', 'nombre', True),
                        ('dataNascita', 'string ISO 8601', 'fecha de nacimiento'), ('nazionalita', 'string', 'nacionalidad'), ('indirizzo', 'string', 'domicilio'),
                        ('dataRilascio', 'string ISO 8601', 'fecha de expedición'), ('dataScadenza', 'string ISO 8601', 'validez', True)],
             'rules': ['La lettera del DNI/NIE è di controllo (resto modulo 23): segnala se il formato non è valido', 'Segnala se il documento è scaduto'],
         }},
        {'id': 'declaracion_responsable', 'label': 'Declaración responsable (autodichiarazione)', 'icon': '✍️', 'area': 'anagrafica',
         'indicators': '"DECLARACIÓN RESPONSABLE", "D./Dña. ... con DNI", "DECLARA bajo su responsabilidad", art. 69 Ley 39/2015, art. 140 LCSP',
         'extract': {
             'role': ROLE, 'context': 'Dichiarazione resa sotto la propria responsabilità (art. 69 Ley 39/2015); negli appalti sostituisce provvisoriamente la documentazione (art. 140 LCSP).',
             'fields': [('dichiarante', 'string', 'nombre del declarante', True), ('dniNie', 'string', 'DNI/NIE'), ('qualita', 'string', 'en calidad de / en representación de'),
                        ('societa', 'string', 'empresa representada'), ('nif', 'string', 'NIF de la empresa'), ('oggetto', 'string', 'qué se declara', True),
                        ('expediente', 'string', 'expediente / procedimiento'), ('data', 'string ISO 8601', 'fecha'), ('firmata', 'boolean', 'presenza della firma')],
         }},
        {'id': 'certificado_empadronamiento', 'label': 'Certificado de empadronamiento', 'icon': '👥', 'area': 'anagrafica',
         'indicators': '"CERTIFICADO DE EMPADRONAMIENTO", "Padrón Municipal de Habitantes", Ayuntamiento, domicilio, fecha de alta'},
        {'id': 'escritura_notarial', 'label': 'Escritura notarial / Poder (atto notarile)', 'icon': '📜', 'area': 'anagrafica',
         'indicators': '"ESCRITURA", "PODER", "ANTE MÍ", Notario del Ilustre Colegio, número de protocolo, comparecen, otorgan'},
        # ── GDPR / sicurezza ──
        {'id': 'dpa_accordo_trattamento', 'label': 'Contrato de encargado del tratamiento (DPA, art. 28 RGPD)', 'icon': '🔐', 'area': 'gdpr',
         'indicators': '"encargado del tratamiento", "responsable del tratamiento", art. 28 RGPD, LOPDGDD (LO 3/2018), medidas de seguridad, subencargados'},
        {'id': 'dpia_gdpr', 'label': 'Evaluación de impacto (EIPD / DPIA)', 'icon': '🔐', 'area': 'gdpr',
         'indicators': '"Evaluación de Impacto relativa a la Protección de Datos", EIPD, art. 35 RGPD, AEPD, riesgos, medidas'},
        {'id': 'policy_sicurezza', 'label': 'Política de seguridad (policy di sicurezza / ENS)', 'icon': '🛡️', 'area': 'sicurezza_nis2',
         'indicators': '"Política de Seguridad de la Información", Esquema Nacional de Seguridad (ENS, RD 311/2022), procedimiento, NIS2, versión, aprobada por'},
        {'id': 'incident_report', 'label': 'Informe de incidente de seguridad', 'icon': '🚨', 'area': 'sicurezza_nis2',
         'indicators': '"informe de incidente", "incidente de seguridad", notificación al CCN-CERT / INCIBE-CERT, sistemas afectados, impacto, contención'},
        {'id': 'certificazione_iso', 'label': 'Certificado ISO / ENS (conformità)', 'icon': '🏅', 'area': 'sicurezza_nis2',
         'indicators': '"CERTIFICADO", ISO 9001 / 14001 / 27001, "Certificación de Conformidad con el Esquema Nacional de Seguridad", entidad de certificación, ENAC, alcance, válido hasta',
         'extract': {
             'role': ROLE, 'context': 'Certificato di conformità a una norma ISO o all\'ENS (categoría básica/media/alta) emesso da un ente accreditato ENAC.',
             'fields': [('norma', 'string', 'es. ISO/IEC 27001:2022 o ENS categoría media', True), ('numeroCertificato', 'string', 'número', True),
                        ('ente', 'string', 'entidad de certificación', True), ('organizzazione', 'string', 'organización certificada', True), ('perimetro', 'string', 'alcance'),
                        ('dataEmissione', 'string ISO 8601', 'fecha de emisión'), ('dataScadenza', 'string ISO 8601', 'válido hasta', True), ('accreditamento', 'string', 'es. ENAC')],
         }},
        # ── Generici ──
        {'id': 'report', 'label': 'Informe / Memoria (relazione)', 'icon': '📊', 'area': 'generici',
         'indicators': '"INFORME", "MEMORIA", "informe técnico", "informe jurídico", "informe de Intervención", periodo, autor'},
        {'id': 'certificato', 'label': 'Certificado (certificato generico)', 'icon': '📜', 'area': 'generici',
         'indicators': '"CERTIFICA", "CERTIFICADO", "hace constar" — solo se nessuna categoria specifica corrisponde'},
        {'id': 'corrispondenza', 'label': 'Oficio / Notificación / Carta (corrispondenza)', 'icon': '✉️', 'area': 'generici',
         'indicators': '"OFICIO", "NOTIFICACIÓN", "Registro de salida", "Estimado/a", "En relación con", remitente/destinatario'},
        {'id': 'modulo', 'label': 'Solicitud / Instancia (modulo)', 'icon': '📄', 'area': 'generici',
         'indicators': '"SOLICITUD", "INSTANCIA", "EXPONE", "SOLICITA", campos a rellenar, casillas'},
        {'id': 'altro', 'label': 'Altro', 'icon': '📁', 'area': 'generici',
         'indicators': 'il documento non rientra in nessuna categoria precedente'},
    ],
}
