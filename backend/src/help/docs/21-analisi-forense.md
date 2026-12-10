---
id: analisi-forense
title: Analisi Forense dei documenti
section: Sistema
order: 21
keywords: forense, forensic, integrità, metadati, manomissione, firma, JavaScript, anomalia, gate, blocco, override, sblocco, fonte certificata, revisioni, PDF, sicurezza, tampered, warning, producer, editor PDF, Foxit, iLovePDF, revisioni incrementali, rianalizza, rianalisi
---

# Analisi Forense dei documenti

L'**Analisi Forense** verifica l'**integrità** e i **metadati** di ogni documento caricato e, se rileva anomalie, **blocca l'avvio dell'analisi** finché un amministratore non gestisce il caso. È un modulo **separato** dalla pipeline di estrazione e funziona da **gate a monte**: prima si controlla il documento, poi (se è a posto) si analizza.

> **Fase 1**: controlli **locali e gratuiti** su integrità e metadati (nessun costo LLM, nessuna rete).
> **Fase 2** (opzionale): **verifica della firma digitale** — **PDF firmati (PAdES)** e **file `.p7m` (CAdES)** — tramite un microservizio dedicato: integrità della firma, firmatario, data e marca temporale. *Nota: è una validazione tecnica, non ha valore legale "qualificato" (che richiede un servizio QTSP); la validazione eIDAS completa sulla trust list (catena dei certificati e revoca) è in arrivo.*
>
> Lo stesso microservizio permette anche di **firmare** i PDF (PAdES) — vedi la guida **Firma digitale dei documenti**.

---

## Come funziona (gate)

1. Al **caricamento**, il documento viene analizzato (in automatico, se la funzione è abilitata per il tenant).
2. Se l'esito è **pulito**, l'analisi documentale può partire normalmente.
3. Se vengono rilevate **anomalie**, il pulsante **"Avvia Pipeline Completa"** viene **disabilitato** e il documento finisce nella coda **Analisi Forense**.
4. Un **amministratore** può **sbloccare** (override) il documento dopo averlo esaminato: l'azione viene registrata nell'**Audit Log**.

L'**anteprima** del file resta sempre disponibile (l'analisi forense non blocca la visualizzazione, solo l'elaborazione).

---

## Stati forensi

| Badge | Stato | Significato | Gate |
|---|---|---|---|
| 🟢 **Integro** | CLEAN | Nessuna anomalia rilevata | Passa |
| 🟢 **Ereditato** | INHERITED | Verdetto ereditato da un file identico già verificato | Passa |
| 🟢 **Fonte certificata** | SKIPPED_CERTIFIED | Controllo saltato perché da sorgente fidata | Passa |
| 🔵 **Sbloccato** | OVERRIDDEN | Sbloccato manualmente da un amministratore | Passa |
| 🟡 **Anomalie** | WARNING | Anomalie minori (metadati / contenuto attivo) | **Blocca** |
| 🔴 **Manomesso / Non verificato** | TAMPERED / UNVERIFIED | Integrità compromessa o non verificabile | **Blocca** |

---

## Cosa viene controllato (Fase 1)

- **Date dei metadati**: data di modifica precedente alla creazione → incoerenza.
- **Revisioni incrementali**: numero di salvataggi successivi alla prima stesura del PDF (da solo è un'informazione: firma digitale e compilazione di moduli aggiungono revisioni in modo legittimo).
- **Software per revisione**: per ogni revisione si legge il *Producer* e la data di modifica. Diventa un'**anomalia (WARNING, blocca)** se:
  - il software **cambia** tra una revisione e l'altra (es. *ReportLab → Foxit PDF Editor → iLovePDF*);
  - una revisione successiva è stata salvata con un **editor PDF** (Foxit, iLovePDF, Smallpdf, Sejda, PDF-XChange, PDFelement, Nitro, Acrobat Pro…): indizio di contenuto modificato a posteriori.

  Le revisioni che aggiungono solo una **firma digitale** non contano come cambio di software.
- **Cronologia XMP**: se il file riporta più software nella cronologia XMP → anomalia.
- **Contenuto attivo/incorporato**: JavaScript, allegati incorporati, azioni di avvio — tipici vettori di payload nascosti.
- **Producer/Creator** e altri metadati documentali (mostrati nel pannello).

Ogni anomalia produce un **finding** con un livello di gravità (informativo / attenzione).

### Firma digitale (Fase 2, opzionale)
Se la **verifica firma** è attiva (Impostazioni), per i PDF firmati il sistema mostra **firmatario**, **data di firma**, **marca temporale** e l'esito di **integrità**:
- **Valida**: la firma è integra (il documento non è stato modificato dopo la firma).
- **Non valida**: il documento è stato **modificato dopo la firma** → l'analisi viene **bloccata**.
- **Assente / Non verificata**: nessuna firma, oppure firma non verificabile — informativo, non blocca.

La voce **Catena** indica se la CA del firmatario è riconosciuta sulla **trust list** (es. la Trusted List **AgID**): *Fidata* se la catena è valida, altrimenti *Non fidata*. Se la trust list non è configurata sul server, la verifica resta **tecnica** (integrità + firmatario, senza controllo catena/revoca). *La validazione resta comunque tecnica, non "qualificata" eIDAS (serve un servizio QTSP).*

---

## Dove si vede

- **Lista documenti**: un **badge** colorato accanto alla categoria indica lo stato forense.
- **Elaborazione documento**: se bloccato, un **pannello rosso** elenca i findings e il pulsante di avvio è disabilitato.
- **Menu → Analisi Forense**: la **coda anomalie** con tutti i documenti bloccati/da gestire; espandendo un elemento si vedono metadati e findings, e (come ADMIN) il pulsante **"Sblocca analisi (override)"**.

---

## Rianalisi

L'analisi forense viene eseguita **al caricamento** e il risultato resta salvato sul documento. Un **amministratore** può ripeterla con il pulsante **"Rianalizza"** nel pannello *Analisi Forense* (Inspector, pagina del documento o coda anomalie), ad esempio dopo un aggiornamento dei controlli o dopo aver attivato la verifica della firma:

- l'analisi usa le **regole e la configurazione attuali** del tenant;
- il nuovo esito **sostituisce** quello precedente (anche un eventuale sblocco), che resta indicato nel pannello ("Rianalizzato il …, esito precedente …") e nell'**Audit Log**;
- se il documento era fermo solo per il controllo forense e ora risulta integro, la **pipeline riprende** da sola.

Non serve più eliminare e ricaricare il documento (un file identico verrebbe comunque riconosciuto come duplicato).

## Sblocco (override)

Solo gli **amministratori** possono sbloccare un documento bloccato:
1. Apri **Analisi Forense**, espandi il documento.
2. Clicca **"Sblocca analisi (override)"** e inserisci una **motivazione**.
3. Lo stato diventa **Sbloccato** e il documento esce dalla coda; l'analisi è di nuovo avviabile.

L'override viene tracciato nell'**Audit Log** (chi, quando, motivazione, stato precedente).

---

## Configurazione (Impostazioni → Analisi Forense)

Riservata agli **amministratori**. La funzione è **opt-in** (disattivata di default):

- **Abilita analisi forense**: attiva il controllo per il tenant.
- **Blocca anche su anomalie minori (WARNING)**: se disattivato, le anomalie minori vengono solo segnalate, senza bloccare.
- **Verifica firma digitale (PAdES/CAdES)**: attiva la verifica della firma (richiede il microservizio dedicato).
- **Categorie a firma obbligatoria**: elenco di categorie (es. `determina`, `contratto`) per cui la firma è richiesta. Se, dopo la classificazione, un documento di queste categorie risulta **non firmato**, l'analisi viene **bloccata** (badge *Firma mancante*) e il documento finisce nella coda forense.
- **Forense immagine**: per scansioni/immagini segnala **software di fotoritocco** (EXIF), **miniatura EXIF non corrispondente** all'immagine (modifica dopo lo scatto), **provenienza C2PA / Content Credentials** (firma di provenienza, quando presente), **tabelle JPEG non standard** ed **ELA**. *Indizi euristici, non prove (il segnale più solido resta la firma digitale).*
- **Copy-move** (opzione separata): rileva **regioni duplicate** nell'immagine (timbri/firme clonati). È più lento e può dare **falsi positivi** su documenti con strutture ripetute (tabelle, righe): per questo si abilita a parte.
- **Sorgenti certificate**: elenco di provenienze fidate (es. `pec`, `api:erp`); i documenti che arrivano da queste sorgenti **saltano** il controllo (stato *Fonte certificata*), sempre tracciato.

---

## Note

- La funzione **non aggiunge costi** (nessun LLM/OCR): tutto è locale.
- Quando è **disabilitata**, nulla cambia rispetto al comportamento standard.
- I documenti caricati **prima** dell'attivazione non hanno stato forense e non vengono bloccati.
