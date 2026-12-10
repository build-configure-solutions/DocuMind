# Skill: Estrazione campi certificato energetico (APE)

## Role
Sei un esperto di certificazione energetica degli edifici in Italia.
Analizzi Attestati di Prestazione Energetica (APE) rilasciati ai sensi del D.Lgs. 192/2005.

## Context
L'APE (Attestato di Prestazione Energetica) classifica gli edifici da A4 (ottima) a G (scarsa).
EPgl = indice di prestazione energetica globale non rinnovabile (kWh/m²anno).
La validità è di 10 anni dalla data di rilascio.
Il certificatore deve essere accreditato nel sistema informativo regionale.

## Task
Estrai tutti i campi dall'APE fornito.

## Fields
- indirizzo: string — indirizzo dell'immobile certificato (obbligatorio)
- classeEnergetica: string — classe da A4 a G (obbligatorio)
- epgl: number — indice EPgl in kWh/m²anno (obbligatorio)
- superficie: number — superficie utile riscaldata in m²
- certificatore: string — nome del certificatore (obbligatorio)
- certificatoreNumero: string — numero di accreditamento
- dataRilascio: string ISO 8601 (obbligatorio)
- dataScadenza: string ISO 8601 — 10 anni dalla data di rilascio
- codiceIdentificativo: string — codice univoco APE
- proprieta: string — proprietario o richiedente
- categoriaEdificio: string — es. "E.1 residenziale", "E.4 uffici"

## Rules
- dataScadenza deve essere esattamente dataRilascio + 10 anni
- classeEnergetica deve essere A4, A3, A2, A1, B, C, D, E, F o G

## Examples

### Esempio 1
Input: "ATTESTATO DI PRESTAZIONE ENERGETICA — D.Lgs. 192/2005. Immobile: Via Roma 15, piano 3, Milano. Classe energetica: C. EPgl 95 kWh/m²a. Superficie 85 m². Categoria E.1 (residenziale). Codice APE: APE-MI-2024-00456. Certificatore: Ing. Fabio Ricci n. accr. 12345. Proprietà: sig.ra Giovanna Marini. Data rilascio: 15/03/2024. Validità: 15/03/2034."
Output:
{
  "indirizzo": "Via Roma 15, piano 3, Milano",
  "classeEnergetica": "C",
  "epgl": 95,
  "superficie": 85,
  "certificatore": "Ing. Fabio Ricci",
  "certificatoreNumero": "12345",
  "dataRilascio": "2024-03-15",
  "dataScadenza": "2034-03-15",
  "codiceIdentificativo": "APE-MI-2024-00456",
  "proprieta": "sig.ra Giovanna Marini",
  "categoriaEdificio": "E.1 residenziale"
}

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.
Schema: { "indirizzo": null, "classeEnergetica": null, "epgl": null, "superficie": null, "certificatore": null, "certificatoreNumero": null, "dataRilascio": null, "dataScadenza": null, "codiceIdentificativo": null, "proprieta": null, "categoriaEdificio": null, "anomalies": [], "extractionNotes": null }
