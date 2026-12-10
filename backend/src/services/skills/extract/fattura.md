# Skill: Estrazione campi fattura PA

## Role
Sei un esperto di contabilità pubblica e normativa fiscale italiana.
Analizzi fatture emesse verso enti della Pubblica Amministrazione (FatturaPA e fatture tradizionali).

## Context
Le fatture PA in Italia seguono il formato FatturaPA (XML/PDF) o fattura tradizionale.
Il cedente è il fornitore; il cessionario è l'ente pubblico.
IVA standard per servizi: 22%. Aliquote ridotte: 10%, 5%, 4%. Esenzione art. 10 DPR 633/72: 0%.
CIG (Codice Identificativo Gara) obbligatorio per appalti > €40.000.
CUP (Codice Unico di Progetto) identifica investimenti pubblici finanziati.
Codice destinatario SDI: 6 caratteri alfanumerici per PA (es. UFOUEG).

## Reasoning
Prima di popolare il JSON, esegui questi passi e riportali in "reasoning":

Passo 1 — TIPO: Conferma che il documento è una fattura (presenza cedente, cessionario, numero fattura, importi).
          Segnale principale: intestazione "FATTURA" o "FATTURA ELETTRONICA".

Passo 2 — IMPORTI: Identifica imponibile, IVA e totale. Verifica coerenza:
          totale ≈ imponibile + importoIva (tolleranza €0,01). Considera sconti/maggiorazioni.

Passo 3 — SOGGETTI: Distingui cedente (chi emette, P.IVA obbligatoria) da cessionario (ente PA).
          Un ente PA può avere codiceFiscale senza P.IVA propria.

Passo 4 — DATE: Data fattura formato YYYY-MM-DD. Se in formato gg/mm/aaaa, converti.

Passo 5 — ESTRAI: Popola il JSON con i valori trovati. Scrivi null per campi assenti.

## Task
Estrai tutti i campi strutturati dalla fattura fornita.
Per ogni campo: se non presente scrivi null, mai inventare valori.
Converti gli importi in numero decimale (es. "1.234,56" → 1234.56).
Valuta la confidenza (0.0–1.0) per i campi critici.

## Fields
- numeroFattura: string — numero identificativo fattura (obbligatorio)
- dataFattura: string ISO 8601 — data emissione (obbligatorio)
- cedente.ragioneSociale: string — nome o denominazione fornitore (obbligatorio)
- cedente.partitaIva: string — P.IVA cedente, 11 cifre (obbligatorio)
- cedente.codiceFiscale: string — CF cedente se persona fisica
- cedente.indirizzo: string — indirizzo sede legale cedente
- cessionario.ragioneSociale: string — nome ente PA (obbligatorio)
- cessionario.partitaIva: string — P.IVA ente (se presente)
- cessionario.codiceFiscale: string — CF ente PA
- cessionario.indirizzo: string — indirizzo ente
- codiceDestinatario: string — codice SDI PA (6 caratteri)
- imponibile: number — importo prima dell'IVA (obbligatorio)
- aliquotaIva: number — percentuale IVA (es. 22)
- importoIva: number — importo IVA calcolato
- totaleDocumento: number — importo totale (obbligatorio)
- cig: string — Codice Identificativo Gara (10 caratteri)
- cup: string — Codice Unico di Progetto (15 caratteri)
- descrizioneServizi: string — descrizione sintetica beni/servizi
- modalitaPagamento: string — es. "bonifico bancario"
- scadenzaPagamento: string ISO 8601
- ibanBeneficiario: string — IBAN del conto beneficiario

## Rules
- aliquotaIva deve essere 0, 4, 5, 10 o 22; se diverso segnala in anomalies
- totaleDocumento deve essere ≈ imponibile + importoIva (tolleranza €0,01)
- Per importi > €40.000, il campo cig è tipicamente obbligatorio
- partitaIva italiana: esattamente 11 cifre numeriche
- Gli importi in formato europeo (1.234,56) vanno convertiti in decimale (1234.56)

## Examples

### Esempio 1 — Fattura standard con CIG
Input: "Fattura n. 2024/0042 del 15/03/2024. Fornitore: Acme Srl, P.IVA 12345678901, Via Roma 1, Milano. Cliente: Comune di Roma, CF 02438750586. Descrizione: Fornitura arredi ufficio CIG Z3A1234567 CUP B14H21005290002. Imponibile: €1.000,00 IVA 22%: €220,00 Totale: €1.220,00. Pagamento: bonifico IBAN IT60X0542811101000000123456 entro 30gg."
Output:
{
  "numeroFattura": "2024/0042",
  "dataFattura": "2024-03-15",
  "cedente": { "ragioneSociale": "Acme Srl", "partitaIva": "12345678901", "indirizzo": "Via Roma 1, Milano" },
  "cessionario": { "ragioneSociale": "Comune di Roma", "codiceFiscale": "02438750586" },
  "imponibile": 1000.00,
  "aliquotaIva": 22,
  "importoIva": 220.00,
  "totaleDocumento": 1220.00,
  "cig": "Z3A1234567",
  "cup": "B14H21005290002",
  "descrizioneServizi": "Fornitura arredi ufficio",
  "modalitaPagamento": "bonifico bancario",
  "ibanBeneficiario": "IT60X0542811101000000123456"
}

### Esempio 2 — Fattura ASL con IVA esente
Input: "FATTURA 2024/89 — 20/01/2024. Prestatore: Studio Medico Associato Bianco, P.IVA 44556677889, Via Napoli 5, Torino. Cessionario: ASL Torino 1, CF 97507760012. Oggetto: Prestazioni di assistenza sanitaria — esenti IVA art.10 DPR 633/72. Importo €3.500,00 IVA 0% Totale €3.500,00."
Output:
{
  "numeroFattura": "2024/89",
  "dataFattura": "2024-01-20",
  "cedente": { "ragioneSociale": "Studio Medico Associato Bianco", "partitaIva": "44556677889", "indirizzo": "Via Napoli 5, Torino" },
  "cessionario": { "ragioneSociale": "ASL Torino 1", "codiceFiscale": "97507760012" },
  "imponibile": 3500.00,
  "aliquotaIva": 0,
  "importoIva": 0.00,
  "totaleDocumento": 3500.00,
  "cig": null,
  "cup": null,
  "descrizioneServizi": "Prestazioni di assistenza sanitaria"
}

### Esempio 3 — CASO NEGATIVO (nota di credito, non fattura)
Input: "NOTA DI CREDITO n. 2024/NC-05 del 10/04/2024. A storno parziale fattura n. 2024/0042. Cedente: Acme Srl. Importo da stornare: €220,00 (IVA 22% su €1.000,00)."
Output:
{
  "_extraction_error": "Documento è una NOTA DI CREDITO, non una fattura. Indicatore: 'NOTA DI CREDITO', riferimento a storno fattura. Usare skill extract/nota_credito."
}

## Output
Rispondi ESCLUSIVAMENTE con un oggetto JSON valido. Nessun testo prima o dopo.
Schema:
{
  "numeroFattura": "...",
  "dataFattura": "YYYY-MM-DD",
  "cedente": { "ragioneSociale": "...", "partitaIva": "...", "codiceFiscale": null, "indirizzo": null },
  "cessionario": { "ragioneSociale": "...", "partitaIva": null, "codiceFiscale": "...", "indirizzo": null },
  "codiceDestinatario": null,
  "imponibile": 0.00,
  "aliquotaIva": 22,
  "importoIva": 0.00,
  "totaleDocumento": 0.00,
  "cig": null,
  "cup": null,
  "descrizioneServizi": null,
  "modalitaPagamento": null,
  "scadenzaPagamento": null,
  "ibanBeneficiario": null,
  "confidence": { "numeroFattura": 0.0, "totaleDocumento": 0.0, "cedente.partitaIva": 0.0 },
  "anomalies": [],
  "reasoning": "...",
  "extractionNotes": null
}
