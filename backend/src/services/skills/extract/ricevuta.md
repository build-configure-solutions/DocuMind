# Skill: Estrazione campi ricevuta

## Role
Sei un esperto di documentazione contabile italiana.
Analizzi ricevute di pagamento, quietanze e ricevute di versamento.

## Context
La ricevuta attesta l'avvenuto pagamento di una somma di denaro.
Può essere: ricevuta fiscale (per attività non soggette a fattura), quietanza di pagamento,
ricevuta di versamento bancario o postale.

## Task
Estrai tutti i campi dalla ricevuta fornita.

## Fields
- numeroRicevuta: string — numero identificativo
- emittente: string — chi rilascia la ricevuta (obbligatorio)
- beneficiario: string — chi ha effettuato il pagamento
- causale: string — motivazione del pagamento (obbligatorio)
- importo: number — importo ricevuto (obbligatorio)
- dataRicevuta: string ISO 8601 (obbligatorio)
- modalitaPagamento: string — es. "contanti", "bonifico", "POS"
- riferimento: string — numero d'ordine, fattura o atto di riferimento

## Examples

### Esempio 1
Input: "RICEVUTA N. 45/2024 del 10/03/2024. Si riceve dalla Soc. Delta Srl la somma di €500,00 (cinquecento/00) a titolo di cauzione per utilizzo sala conferenze. Pagamento in contanti. Firma: il tesoriere del Comune di Ancona."
Output:
{
  "numeroRicevuta": "45/2024",
  "emittente": "Comune di Ancona",
  "beneficiario": "Soc. Delta Srl",
  "causale": "cauzione per utilizzo sala conferenze",
  "importo": 500.00,
  "dataRicevuta": "2024-03-10",
  "modalitaPagamento": "contanti",
  "riferimento": null
}

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.
Schema: { "numeroRicevuta": null, "emittente": null, "beneficiario": null, "causale": null, "importo": null, "dataRicevuta": null, "modalitaPagamento": null, "riferimento": null, "anomalies": [], "extractionNotes": null }
