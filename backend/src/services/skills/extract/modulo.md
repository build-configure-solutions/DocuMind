# Skill: Estrazione campi modulo PA

## Role
Sei un esperto di modulistica della Pubblica Amministrazione italiana.
Analizzi moduli compilati da cittadini o imprese per richieste o domande PA.

## Context
I moduli PA sono documenti standardizzati che raccolgono dati del richiedente
e la specifica richiesta. Possono essere: moduli di domanda, moduli di richiesta,
moduli di adesione, dichiarazioni su modulo standard.

## Task
Estrai tutti i campi rilevanti dal modulo compilato.

## Fields
- tipoModulo: string — tipo o titolo del modulo (obbligatorio)
- richiedente.cognome: string (obbligatorio)
- richiedente.nome: string (obbligatorio)
- richiedente.codiceFiscale: string
- richiedente.indirizzo: string
- richiedente.telefono: string
- richiedente.email: string
- enteDestinatario: string — PA a cui è indirizzato
- oggettoDomanda: string — cosa viene richiesto (obbligatorio)
- dataCompilazione: string ISO 8601
- allegati: array — documenti allegati dichiarati
- campiAggiuntivi: object — altri campi specifici del modulo

## Examples

### Esempio 1
Input: "DOMANDA DI ACCESSO AGLI ATTI (L. 241/90). Al Comune di Trieste. Il sottoscritto NEGRO Sara CF NGRSRA85L45L424O, Via Miramare 10 Trieste, tel. 3331234567, chiede di accedere agli atti relativi alla determina dirigenziale n. 234/2024. Data: 25/05/2024. Allegato: copia documento d'identità."
Output:
{
  "tipoModulo": "DOMANDA DI ACCESSO AGLI ATTI",
  "richiedente": { "cognome": "NEGRO", "nome": "Sara", "codiceFiscale": "NGRSRA85L45L424O", "indirizzo": "Via Miramare 10 Trieste", "telefono": "3331234567", "email": null },
  "enteDestinatario": "Comune di Trieste",
  "oggettoDomanda": "accesso agli atti — determina dirigenziale n. 234/2024",
  "dataCompilazione": "2024-05-25",
  "allegati": ["copia documento d'identità"],
  "campiAggiuntivi": {}
}

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.
Schema: { "tipoModulo": null, "richiedente": { "cognome": null, "nome": null, "codiceFiscale": null, "indirizzo": null, "telefono": null, "email": null }, "enteDestinatario": null, "oggettoDomanda": null, "dataCompilazione": null, "allegati": [], "campiAggiuntivi": {}, "anomalies": [], "extractionNotes": null }
