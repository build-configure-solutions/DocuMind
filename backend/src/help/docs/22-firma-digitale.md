---
id: firma-digitale
title: Firma digitale dei documenti
section: Sistema
order: 22
keywords: firma, firmare, digitale, PAdES, certificato, PKCS12, p12, marca temporale, TSA, eIDAS, signed, firmato, scarica firmato, qualificata, avanzata, sigillo, sicurezza, NIS2
---

# Firma digitale dei documenti

DocuMind può **firmare digitalmente** i documenti PDF con una firma **PAdES** (lo standard ETSI per i PDF), apponendo opzionalmente una **marca temporale**. È utile per dare valore probatorio ai documenti approvati (es. delibere, contratti, report di incidente NIS2).

> La firma è **avanzata**, basata su un certificato dell'ente in formato **PKCS#12** (`.p12`). Non è una firma **qualificata** eIDAS (che richiede un prestatore di servizi fiduciari QTSP/HSM): quella è un'estensione opzionale futura.

---

## Chi può firmare

I ruoli **ADMIN** e **REVIEWER**. La firma è **on-demand** (manuale): si firma un documento quando serve, non automaticamente.

---

## Come si firma (dalla pagina Documenti)

1. Apri la pagina **Documenti**.
2. Sui **PDF** in stato **COMPLETED**, nella colonna azioni compare il pulsante **Firma** (icona penna). *Compare solo se il servizio di firma è configurato (vedi sotto).*
3. Click → conferma → il documento viene firmato.
4. Dopo la firma, al posto del pulsante Firma compare **Scarica firmato** (icona verde): scarica il **PDF firmato**.

**L'originale non viene modificato.** Il PDF firmato è un **artefatto separato**, conservato accanto all'originale. Se la cifratura a riposo è attiva, anche il file firmato è cifrato a riposo.

Ogni firma è **tracciata nell'Audit Log** come evento `SIGN_DOCUMENT` (chi, quando).

---

## Cosa garantisce la firma

- **Integrità**: qualsiasi modifica al PDF dopo la firma rende la firma **non valida** (rilevabile dalla verifica).
- **Firmatario e data**: il certificato identifica chi ha firmato e quando.
- **Marca temporale** (se configurata una TSA): aggiunge una data certa indipendente → firma **PAdES-T**.

Un PDF firmato può essere ri-controllato in qualunque momento dal modulo **Analisi Forense** (verifica firma): integrità, firmatario, data, marca temporale. *Con un certificato self-signed di test la firma risulta valida ma "tecnica" (catena non fidata); con un certificato emesso da una CA dell'ente la catena diventa fidata.*

---

## Configurazione (amministratore / deploy)

La firma usa il microservizio **signature-verifier** (lo stesso dell'analisi forense). Il **certificato non lascia mai quel container**.

Variabili da impostare **sul servizio signature-verifier**:

| Variabile | Significato |
|---|---|
| `SIGNING_CERT_PATH` | Path **interno al container** del `.p12` (es. `/certs/firma.p12`) |
| `SIGNING_CERT_PASSWORD` | Password del `.p12` |
| `SIGNING_TSA_URL` | (opzionale) URL di una TSA RFC3161 → marca temporale |

Il `.p12` va montato come volume (es. cartella `./certs` → `/certs:ro`). **Senza certificato valido la firma è disattivata**: l'endpoint risponde 503 e il pulsante **Firma** resta nascosto.

Per lo sviluppo si può generare un certificato di test con lo script `gen_test_cert.py` del microservizio (vedi il suo README). In produzione usare un `.p12` emesso da una CA dell'ente.
