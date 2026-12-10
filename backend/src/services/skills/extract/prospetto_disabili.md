# Skill: Estrazione campi prospetto informativo disabili (L.68/99)

## Role
Sei un esperto di normativa sul collocamento obbligatorio in Italia.
Analizzi prospetti informativi disabili presentati ai sensi della L. 68/1999.

## Context
I datori di lavoro con ≥ 15 dipendenti devono presentare il prospetto informativo
ai Centri per l'Impiego entro il 31 gennaio di ogni anno (L. 68/1999, art. 9).
Quota di riserva: 7% per aziende > 50 dipendenti; 2 unità per 36-50; 1 unità per 15-35.

## Task
Estrai tutti i campi dal prospetto informativo.

## Fields
- datoreLavoro.ragioneSociale: string (obbligatorio)
- datoreLavoro.codiceFiscale: string
- annoRiferimento: number (obbligatorio)
- dataTrasmissione: string ISO 8601
- dipendentiTotali: number (obbligatorio)
- quotaObbligo: number — numero di disabili obbligatori
- disabiliInForza: number — disabili effettivamente assunti
- scoperture: number — posti scoperti da coprire
- centroImpiegoRiferimento: string

## Examples

### Esempio 1
Input: "PROSPETTO INFORMATIVO DISABILI — L. 68/1999. Anno 2023. Datore: Costruzioni Rossi Srl CF 12345678901. Trasmesso il 31/01/2024. Dipendenti totali: 75. Quota obbligo: 5. Disabili in forza: 4. Scoperture: 1. CPI riferimento: CPI di Firenze."
Output:
{
  "datoreLavoro": { "ragioneSociale": "Costruzioni Rossi Srl", "codiceFiscale": "12345678901" },
  "annoRiferimento": 2023,
  "dataTrasmissione": "2024-01-31",
  "dipendentiTotali": 75,
  "quotaObbligo": 5,
  "disabiliInForza": 4,
  "scoperture": 1,
  "centroImpiegoRiferimento": "CPI di Firenze"
}

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido.
Schema: { "datoreLavoro": { "ragioneSociale": null, "codiceFiscale": null }, "annoRiferimento": null, "dataTrasmissione": null, "dipendentiTotali": null, "quotaObbligo": null, "disabiliInForza": null, "scoperture": null, "centroImpiegoRiferimento": null, "anomalies": [], "extractionNotes": null }
