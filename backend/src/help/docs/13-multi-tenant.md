---
id: multi-tenant
title: Architettura multi-tenant e SuperAdmin
section: Architettura
order: 13
keywords: preventivo, simulazione, valuta, cambio, euro, dollari, schede, multi-tenant, tenant, superadmin, schema, postgresql, provisioning, quota, isolamento, attivazione, archiviazione, slug, dbSchema, token, pagine, reset, costi piattaforma, template library, cross-tenant
---

# Architettura multi-tenant e SuperAdmin

DocuMind AI è costruito per servire **più organizzazioni indipendenti** (Comuni, Enti, Aziende) sulla stessa infrastruttura, con dati completamente isolati tra loro. Ogni organizzazione è un **tenant**.

---

## Isolamento dei dati

L'isolamento è realizzato a livello di **schema PostgreSQL**: ogni tenant ha il proprio schema fisico nel database (es. `tenant_comune_milano`, `tenant_provincia_roma`). Non c'è condivisione di tabelle tra tenant — un bug o una query errata di un tenant non può esporre i dati di un altro.

```
PostgreSQL
├── schema: schema_system        ← registro centrale dei tenant
├── schema: tenant_comune_milano ← tutti i dati del Comune di Milano
├── schema: tenant_provincia_roma
└── schema: tenant_acme_spa
```

Il **TenantManager** gestisce una **connection pool dedicata per tenant** (max 5 connessioni Prisma + 5 per query raw pgvector). I client vengono creati al primo accesso e mantenuti in memoria — non c'è overhead di connessione per ogni richiesta. *(Nota: I limiti sono stati tarati a 5 per massimizzare la concorrenza e prevenire l'esaurimento delle risorse del database centrale).*

---

## Identificazione del tenant

Ogni richiesta API include l'identificatore del tenant tramite:
- **URL** — il segmento iniziale del percorso: `http://localhost:3000/comune-milano/documents`
- **Header HTTP** — `x-tenant-slug: comune-milano` (usato dalle API programmatiche)

Il middleware `resolveTenant` verifica che il tenant esista e sia attivo, inietta il client Prisma corretto nel contesto della richiesta. Se il tenant è disattivato o non esiste, ogni richiesta riceve `404 Tenant not found or inactive`.

---

## Pannello SuperAdmin

Accessibile all'URL:
```
http://localhost:3000/superadmin/dashboard
```

Richiede login con credenziali **SUPER_ADMIN** o **SUPER_AUDITOR**. Questo login è separato da quello dei tenant ordinari.

La console è divisa in **schede** (la scheda aperta resta nell'indirizzo, es. `…/superadmin/dashboard?tab=preventivi`):

| Scheda | Contenuto |
|---|---|
| **Enti** | elenco dei tenant, creazione (*Provision Nuovo Tenant*), utenti, archiviazione |
| **Costi piattaforma** | costi aggregati di tutti i tenant |
| **Simulazione preventivi** | stima dei costi per un ente nuovo (vedi sotto) |
| **Template library** | template cross-tenant e libreria starter |
| **Audit log** | audit log di tutti i tenant |
| **Configurazione** | valuta dei costi (cambio USD → EUR), provider LLM/OCR, catalogo modelli, modelli per fase, storage |
| **Branding** | logo, nome e colori (white-label) |
| **Licenza** | chiave di licenza e limiti |

---

## Gestione tenant

### Creare un nuovo tenant (solo SUPER_ADMIN)

1. Clicca **Nuovo Tenant**
2. Compila i campi:
   - **Slug** — identificatore breve, immutabile, usato nell'URL (es. `comune-milano`). Solo lettere, numeri, trattini.
   - **Nome** — denominazione estesa (es. "Comune di Milano")
   - **Tipo** — Comune, Provincia, Regione, Azienda, Altro
   - **Codice Fiscale** — opzionale, per identificazione legale
   - **Schema DB** — nome dello schema PostgreSQL (generato automaticamente dallo slug: `tenant_comune_milano`)
3. Il sistema:
   - Registra il tenant nel `schema_system`
   - Esegue il **provisioning fisico** dello schema PostgreSQL (crea tabelle, indici, estensioni pgvector)
   - Se il provisioning fallisce, il record logico viene automaticamente eliminato (rollback)

> Lo **slug è immutabile** dopo la creazione — cambiare lo slug richiederebbe migrare tutti i dati e le URL degli utenti. Usa uno slug definitivo fin dall'inizio.

### Modificare un tenant

Si possono modificare: Nome, Tipo, Codice Fiscale. Il sistema ridetermina automaticamente il nome schema dallo slug e, se necessario, esegue un **rename dello schema PostgreSQL** in modo trasparente.

### Attivare / Disattivare

Il toggle **Attivo/Inattivo** blocca immediatamente l'accesso al tenant:
- Le connessioni attive vengono chiuse (il client viene rimosso dalla cache)
- Tutte le nuove richieste per quel tenant ricevono 404
- I dati rimangono intatti nel database

Utile per: manutenzione programmata, sospensione per morosità, onboarding graduale.

### Archiviare un tenant

L'archiviazione è un **soft-disable** con marcatura temporale (`archivedAt`). Comportamento identico alla disattivazione, ma con semantica diversa: indica che il tenant è in stato permanente di non-utilizzo anziché temporaneamente offline.

### Eliminare un tenant (HARD DELETE — irreversibile)

1. Disconnette il client dalla cache
2. Esegue `DROP SCHEMA tenant_xxx CASCADE` — elimina fisicamente tutte le tabelle e i dati
3. Elimina il record logico dal registro di sistema

> **Attenzione**: questa operazione è permanente. Non esiste un cestino. Prima di procedere, esegui un backup manuale del database se i dati potrebbero servire in futuro.

---

## Gestione utenti cross-tenant

Il SuperAdmin può creare, modificare ed eliminare utenti in qualsiasi tenant senza effettuare il login come ADMIN di quel tenant. Accesso dal pannello SuperAdmin → seleziona un tenant → tab Utenti.

Le operazioni disponibili sono le stesse dell'ADMIN del tenant: crea utente, cambia ruolo, reset password, elimina.

---

## Quote mensili

Il SuperAdmin può impostare **limiti di consumo mensili** per ogni tenant, per tenere sotto controllo i costi della piattaforma.

| Campo | Descrizione |
|---|---|
| `monthlyTokenQuota` | Numero massimo di token LLM (input+output) elaborabili nel mese |
| `monthlyPageQuota` | Numero massimo di pagine OCR elaborabili nel mese |
| `quotaAlertThreshold` | Soglia (0.0–1.0) al raggiungimento della quale viene emesso un avviso (default: 0.8 = 80%) |

I contatori (`currentMonthTokens`, `currentMonthPages`) si azzerano automaticamente all'inizio di ogni mese tramite il job `startQuotaResetJob`. Se `null`, la quota è illimitata.

### Visualizzare lo stato quota
Il pannello SuperAdmin mostra per ogni tenant:
- Utilizzo token e pagine nel mese corrente
- Percentuale rispetto alla quota (`tokenUsageRatio`, `pageUsageRatio`)
- Data del prossimo reset

---

## Statistiche di costo piattaforma

Il SuperAdmin può visualizzare i costi aggregati di tutti i tenant per periodo (7d, 30d, 90d, 365d):

- **Costo totale piattaforma** (somma di tutti i tenant)
- **Costo per tenant** — ordinati per costo decrescente
- **Breakdown per provider** (Claude, OpenAI, Ollama, Azure DI, Tesseract)
- **Breakdown per operazione** (classification, extraction, validation, assistant)
- **Andamento giornaliero** per tenant

Gli importi sono in **euro**: i listini dei fornitori sono in dollari e vengono convertiti al cambio impostato in *Configurazione → Valuta dei costi*.

---

## Valuta dei costi (cambio USD → EUR)

I fornitori LLM e OCR hanno listini in **dollari USA**, e in dollari sono calcolati e registrati i costi di ogni operazione. Tutte le pagine (Costi dell'ente, Dashboard, Costi piattaforma, simulazioni, export GDPR) mostrano gli importi in **euro** al cambio indicato in *Configurazione → Valuta dei costi* (`1 USD = … EUR`).

- Senza un valore salvato si usa la variabile `USD_EUR_RATE` o, in sua assenza, **0,86**: conviene impostare il cambio corrente.
- Cambiare il tasso **non modifica i dati registrati**: ricalcola solo gli importi mostrati, anche quelli passati.
- Solo il **SUPER_ADMIN** può modificarlo; il SUPER_AUDITOR lo vede in sola lettura.

---

## Simulazione preventivi (ente nuovo)

La scheda **Simulazione preventivi** stima i costi di elaborazione per un ente che non ha ancora uno storico, ad esempio per preparare un'offerta. Funziona come la *Simulazione costi OCR/LLM* della pagina Costi dell'ente (numero di documenti da leggere con OCR e da analizzare con LLM, pagine medie, motore OCR, modello), con in più la scelta dei **consumi per documento** da usare:

- **Valori tipici della pipeline**: consumi standard per fase (classificazione, estrazione, validazione…), utili quando la piattaforma non ha ancora storico;
- **Media di tutti gli enti**: medie per documento calcolate sui documenti elaborati da tutti i tenant negli ultimi 90 giorni (escluso il donor dei template), con il numero di documenti e di enti considerati. Le fasi senza dati restano ai valori tipici.

I valori si possono modificare fase per fase; il pulsante sopra la tabella li ripristina.

---

## Template Library cross-tenant

Il SuperAdmin può vedere tutti i template attivi di tutti i tenant e **copiarne uno** verso uno o più tenant destinatari. Questa funzionalità è utile per:

- Distribuire un template di alta qualità sviluppato su un tenant pilota a tutti gli altri tenant della stessa tipologia
- Standardizzare l'estrazione di una categoria documentale (es. fattura, DURC) su tutta la piattaforma

L'operazione è un **upsert**: se il tenant destinatario ha già un template con lo stesso nome e categoria, viene aggiornato; altrimenti viene creato.

---

## Audit log cross-tenant (SUPER_AUDITOR)

Accedendo da **SuperAdmin → Audit Log**, sia SUPER_ADMIN che SUPER_AUDITOR possono consultare gli eventi di tutti i tenant attivi con filtri combinati:

- **Tenant** specifico o tutti
- **Tipo azione** (es. `DELETE_USER`, `UPLOAD_DOCUMENT`, `CHANGE_ROLE`, `API_KEY_BULK_EXTRACT`)
- **Tipo risorsa** (User, Document, ApiKey...)
- **Attore** (userId)
- **Intervallo date**
- **Paginazione** (max 200 righe per pagina)

Ogni riga riporta anche il tenant di provenienza con nome esteso. L'accesso a questa funzionalità è registrato nel log applicativo.
