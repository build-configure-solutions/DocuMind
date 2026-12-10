---
id: audit-log
title: Audit Log
section: Sistema
order: 19
keywords: audit, log, tracciabilità, eventi, azioni, attore, risorsa, export, CSV, filtri, immutabile, GDPR, sicurezza, accesso, modifica, ruolo, IP, user-agent
---

# Audit Log

L'Audit Log è il registro cronologico e **immutabile** di tutte le azioni significative eseguite nel tenant. Serve per la tracciabilità, la conformità normativa (GDPR, NIS2) e le indagini forensi.

---

## Accesso

Menu laterale → **Audit Log** (sezione Governance). Visibile ai ruoli **ADMIN** e **AUDITOR**.

L'AUDITOR ha accesso in sola lettura al log, senza poter modificare nulla nel sistema. Vedere il log **è a sua volta un evento tracciato**: ogni accesso alla pagina Audit Log registra un evento `VIEW_AUDIT_LOG`.

---

## Struttura di un evento

Ogni record del log contiene:

| Campo | Descrizione |
|---|---|
| **timestamp** | Data e ora esatta dell'evento (UTC) |
| **actor** | Utente che ha eseguito l'azione (username + nome visualizzato) |
| **actorRole** | Ruolo dell'utente al momento dell'evento |
| **action** | Codice azione (vedi lista completa sotto) |
| **resourceType** | Tipo di risorsa coinvolta (`Document`, `User`, `DocumentTemplate`, `ApiKey`, `AuditLog`) |
| **resourceId** | UUID della risorsa coinvolta |
| **oldValue** | Snapshot JSON dello stato precedente (quando applicabile) |
| **newValue** | Snapshot JSON del nuovo stato (quando applicabile) |
| **ipAddress** | Indirizzo IP del client (con supporto X-Forwarded-For per proxy/nginx) |
| **userAgent** | Browser o client utilizzato |
| **tenantSlug** | Tenant di appartenenza (rilevante nel log cross-tenant SuperAdmin) |

---

## Azioni tracciate

### Documenti
| Azione | Quando viene registrata |
|---|---|
| `UPLOAD_DOCUMENT` | Caricamento di un nuovo documento |
| `DELETE_DOCUMENT` | Eliminazione (soft delete) di un documento |
| `RESTORE_DOCUMENT` | Ripristino di un documento eliminato |
| `OVERRIDE_EXTRACTION` | Modifica manuale dei campi estratti da parte di un revisore |
| `REVIEW_ACTION` | Approvazione, rifiuto, invio in revisione, riapertura di un documento |
| `EXPORT_DATA` | Download JSON di un documento, export GDPR, o download del PDF firmato |
| `QUERY_DOCUMENTS` | Interrogazione via API Key enterprise (con contatore documenti) |
| `SIGN_DOCUMENT` | Firma digitale (PAdES) di un documento |
| `ACN_EXPORT` | Generazione della pre-notifica ACN da un incident report (NIS2) |

### Utenti
| Azione | Quando viene registrata |
|---|---|
| `CREATE_USER` | Creazione di un nuovo utente o service account |
| `DELETE_USER` | Eliminazione (soft delete) di un utente o revoca API Key |
| `RESTORE_USER` | Ripristino di un utente eliminato |
| `CHANGE_ROLE` | Modifica del ruolo di un utente (con snapshot prima/dopo) |
| `FORCE_EXPIRE_PASSWORD` | Forzatura scadenza password |
| `RESET_PASSWORD` | Reset password da parte dell'ADMIN |

### Autenticazione
| Azione | Quando viene registrata |
|---|---|
| `AUTH_LOGIN` | Login con successo |
| `AUTH_LOGOUT` | Logout esplicito |

### Templates
| Azione | Quando viene registrata |
|---|---|
| `CREATE_TEMPLATE` | Creazione manuale di un template |
| `UPDATE_TEMPLATE` | Modifica di un template (con diff dello schema) |
| `DELETE_TEMPLATE` | Eliminazione (soft delete) di un template |

### Sistema
| Azione | Quando viene registrata |
|---|---|
| `UPDATE_SETTINGS` | Modifica delle impostazioni del tenant |
| `CHANGE_PERMISSION` | Modifica permessi utente (canViewAllDocuments) |
| `VIEW_AUDIT_LOG` | Accesso alla pagina Audit Log o export CSV |

---

## Filtri disponibili

La pagina Audit Log offre filtri combinabili:

- **Attore** — filtra per un utente specifico (ricerca per username o ID)
- **Azione** — seleziona dal menu a tendina con tutte le azioni disponibili
- **Tipo risorsa** — `Document`, `User`, `DocumentTemplate`, `ApiKey`, `AuditLog`
- **ID risorsa** — cerca eventi su una risorsa specifica (inserisci UUID)
- **Data da / Data a** — intervallo temporale (con selettore calendario)

I filtri sono cumulativi (AND). Paginazione: 50 record per pagina (max 500 per pagina).

---

## Export CSV

Clicca **Esporta CSV** per scaricare fino a **10.000 record** (con i filtri applicati) in formato CSV.

Il file contiene le colonne: `timestamp`, `actor`, `actorRole`, `action`, `resourceType`, `resourceId`, `ipAddress`.

L'export stesso è registrato come evento `VIEW_AUDIT_LOG` nel log per garantire la tracciabilità delle operazioni di audit.

---

## Immutabilità e tamper-evidence

Due livelli di protezione:

1. **Append-only**: i record non possono essere modificati o eliminati dall'applicazione. È enforced a livello di database tramite **trigger PostgreSQL** che blocca qualsiasi `UPDATE`/`DELETE` sulla tabella `AuditLog`.

2. **Catena di hash (tamper-evidence)**: ogni voce porta un `hash` calcolato sul contenuto della voce **più l'hash della voce precedente** (catena). Qualsiasi manomissione — modifica, cancellazione, riordino, inserimento — **rompe la catena** ed è **rilevabile**, anche se eseguita direttamente sul database aggirando il trigger.

Verifica e prova esterna (ruoli **ADMIN/AUDITOR**):
- `GET /api/audit/verify` — verifica l'integrità della catena e restituisce l'esito (ed eventualmente il punto di rottura).
- `GET /api/audit/export-signed` — export JSON dell'intera catena con una **firma del valore finale** (HMAC con la chiave dell'ente, se la cifratura è configurata): un auditor esterno può ricalcolare la catena e verificarla.

> **Inoltro a SIEM**: se il connettore SIEM è attivo, ogni evento di audit viene anche inoltrato al SIEM esterno (vedi guida **Sicurezza e NIS2**).

---

## Audit Log cross-tenant (SUPER_AUDITOR)

Il pannello SuperAdmin espone un log aggregato che raccoglie gli eventi da tutti i tenant attivi. Permette al SUPER_AUDITOR di:
- Cercare per tenant specifico o su tutta la piattaforma
- Applicare gli stessi filtri del log tenant
- Identificare pattern anomali tra tenant diversi (es. accessi massivi da un unico IP)

Vedi la sezione **Architettura multi-tenant** per i dettagli.
