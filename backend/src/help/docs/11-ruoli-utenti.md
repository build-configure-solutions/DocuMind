---
id: ruoli-utenti
title: Ruoli utente e permessi
section: Architettura
order: 11
keywords: ruoli, permessi, utenti, admin, reviewer, user, auditor, superadmin, super_auditor, accesso, visibilità, dipartimento, progetto, gdpr, password, jwt, blacklist, cestino, ripristina, soft delete, hard delete, own-uploads, propri documenti, elimina, interrompi, svuota cestino
---

# Ruoli utente e permessi

DocuMind AI ha due livelli di ruolo distinti: i ruoli **tenant** (operativi, all'interno di un'organizzazione) e i ruoli **platform** (trasversali a tutti i tenant, gestiti dal Super Amministratore).

---

## Ruoli tenant

Ogni utente appartiene a un solo tenant ed ha uno dei seguenti ruoli:

### USER
L'operatore documentale base.

**Può:**
- Caricare documenti (fino a 10 file contemporaneamente, max 50 MB ciascuno)
- Vedere e scaricare i **propri** documenti
- **Gestire i propri documenti** (caricati da lui): approvare / rifiutare / inviare in revisione / riaprire, **interrompere** l'elaborazione, assegnarli a Dipartimento/Progetto/Fascicolo, **eliminarli** (soft-delete → Cestino) e **ripristinarli**
- Usare l'AI Assistant per interrogare l'archivio
- Eseguire ricerche semantiche
- Visualizzare la Dashboard con le proprie statistiche

**Non può:**
- Vedere o gestire i documenti **di altri utenti** (salvo `canViewAllDocuments = true`)
- Approvare / eliminare / interrompere documenti **non caricati da lui**
- Eliminare **definitivamente** (hard delete) o **svuotare il Cestino** — solo ADMIN
- Accedere a Impostazioni, Audit Log, Costi, Compliance
- Creare o modificare template, dipartimenti, progetti

> **Visibilità globale**: l'ADMIN può abilitare `canViewAllDocuments` per singolo utente USER, permettendogli di vedere tutti i documenti del tenant (utile per operatori di sportello o archivisti).

> **Ambito dipartimento**: gli utenti USER e REVIEWER **devono** essere assegnati a un Dipartimento al momento della creazione. Questo vincolo è applicato anche via API.

---

### REVIEWER
Il responsabile della qualità documentale.

**Ha tutto ciò che ha USER, più:**
- Vedere **tutti** i documenti del tenant (indipendentemente da chi li ha caricati)
- Approvare, rifiutare, inviare in revisione e riaprire documenti
- Correggere categoria e campi estratti nella pagina di Revisione
- Creare e modificare Dipartimenti e Progetti nel Catalogo
- Assegnare documenti a Dipartimento/Progetto (singolo e bulk)

---

### ADMIN
L'amministratore dell'organizzazione.

**Ha tutto ciò che ha REVIEWER, più:**
- Gestione utenti del tenant (crea, modifica, elimina, ripristina, reset password, forza scadenza, export GDPR)
- Accesso completo alle **Impostazioni**: provider LLM, motori OCR, storage, parametri validazione
- Gestione API Keys (crea, revoca)
- Accesso al **Costi** (monitoraggio spesa LLM/OCR per provider e operazione)
- Accesso alla **Compliance** (policy, tag, report)
- Accesso all'**Audit Log** del tenant
- Gestione **Templates** (crea, modifica, elimina template di estrazione)
- Avvio e gestione **Batch job** / Ingestione
- **Cestino**: ripristino documenti eliminati e **eliminazione definitiva** (hard delete) singola o **svuota Cestino**
- Modifica della categoria finale e riavvio pipeline da qualsiasi step

> Un ADMIN non può modificare il proprio ruolo. Questo previene escalation accidentali.

---

### AUDITOR
Il responsabile della conformità. Ruolo di sola lettura.

**Può:**
- Vedere il log di **Audit** completo del tenant (tutte le azioni di tutti gli utenti)
- Vedere i report di **Compliance**
- Leggere la lista documenti e i metadati

**Non può:**
- Modificare documenti, utenti, impostazioni
- Approvare/rifiutare documenti
- Eseguire elaborazioni

> L'AUDITOR non compare nel menu di creazione utenti standard — viene assegnato direttamente dall'ADMIN nella scheda Impostazioni → **Security** → Gestione Utenti & Ruoli modificando il ruolo di un utente esistente.

---

## Ruoli platform (Super Amministratore)

I ruoli platform gestiscono l'intera piattaforma multi-tenant e accedono tramite URL separato:
```
http://localhost:3000/superadmin/dashboard
```

### SUPER_ADMIN
Il gestore tecnico della piattaforma.

**Può fare tutto, incluso:**
- Creare nuovi tenant (provisioning schema PostgreSQL dedicato)
- Modificare metadati tenant (nome, tipo, codice fiscale)
- Attivare / disattivare tenant (impedisce l'accesso agli utenti del tenant)
- Archiviare e ripristinare tenant
- Eliminare definitivamente un tenant (drop dello schema DB e di tutti i dati — **irreversibile**)
- Configurare quote mensili per tenant (token LLM, pagine OCR elaborate)
- Gestire utenti di qualsiasi tenant (crea, elimina, reset password, cambia ruolo)
- Visualizzare audit log aggregato cross-tenant
- Visualizzare statistiche di costo aggregate di tutti i tenant
- Vedere e copiare template tra tenant (Template Library)

### SUPER_AUDITOR
Il responsabile della conformità di piattaforma. Ruolo di sola lettura a livello platform.

**Può:**
- Visualizzare tutti i tenant con i loro metadati e stato
- Leggere gli utenti di qualsiasi tenant
- Consultare il **log di audit cross-tenant** (tutti gli eventi di tutti i tenant, con filtri per tenant, azione, risorsa, attore, data)
- Vedere le statistiche di costo aggregate
- Vedere la Template Library cross-tenant

**Non può:**
- Creare, modificare o eliminare tenant
- Creare, modificare o eliminare utenti
- Modificare quote
- Copiare template

> Il SUPER_AUDITOR è tipicamente il responsabile della sicurezza (RSPP/DPO) che deve avere visibilità sulla piattaforma senza poter modificare nulla.

---

## Tabella sinottica permessi

| Azione | USER | REVIEWER | ADMIN | AUDITOR | SUPER_ADMIN | SUPER_AUDITOR |
|---|:---:|:---:|:---:|:---:|:---:|:---:|
| Carica documenti | ✅ | ✅ | ✅ | — | — | — |
| Vede propri documenti | ✅ | ✅ | ✅ | ✅ | — | — |
| Vede tutti i documenti | ⚙️ | ✅ | ✅ | ✅ | — | — |
| Approva/Rifiuta/Interrompi | 🔸 | ✅ | ✅ | — | — | — |
| Elimina soft (→ Cestino) | 🔸 | ✅ | ✅ | — | — | — |
| Ripristina dal Cestino | 🔸 | ✅ | ✅ | — | — | — |
| Svuota Cestino / hard delete | — | — | ✅ | — | — | — |
| Gestisce utenti tenant | — | — | ✅ | — | — | — |
| Impostazioni tenant | — | — | ✅ | — | — | — |
| Audit Log tenant | — | — | ✅ | ✅ | — | — |
| Batch job | — | — | ✅ | — | — | — |
| Gestisce tenant | — | — | — | — | ✅ | — |
| Audit cross-tenant | — | — | — | — | ✅ | ✅ |
| Costi cross-tenant | — | — | — | — | ✅ | ✅ |
| Quota tenant | — | — | — | — | ✅ | — |

⚙️ = solo se `canViewAllDocuments = true`  ·  🔸 = solo sui documenti caricati dall'utente (own-uploads)

---

## Cestino (soft delete)

L'eliminazione di un documento è un **soft delete**: il documento finisce nel **Cestino** (voce dedicata nella barra laterale) e resta **ripristinabile**.

- **USER** vede e ripristina i **propri** documenti eliminati; l'eliminazione è sempre soft (→ Cestino).
- **REVIEWER** vede e ripristina i documenti eliminati del tenant.
- **ADMIN**, oltre a ripristinare, può **eliminare definitivamente** un singolo documento (hard delete) o **svuotare il Cestino**. L'hard delete è **irreversibile** e rimuove anche i log di elaborazione e i feedback collegati.

L'ADMIN configura questi permessi (se l'USER può gestire / eliminare i propri documenti) e i **giorni di conservazione** del Cestino prima dello svuotamento automatico da **Impostazioni → Documenti**. L'enforcement dei permessi è **server-side** (l'interfaccia si limita a mostrare/abilitare le azioni consentite). Ogni azione (elimina, ripristina, hard delete, svuota) è registrata nell'**Audit Log**.

---

## Sicurezza delle sessioni

- Al login viene emesso un **JWT** con scadenza configurabile (default: 24h)
- L'eliminazione di un utente invalida **immediatamente** tutti i suoi token attivi tramite blacklist Redis
- La revoca di una API Key invalida il service account associato e lo aggiunge alla blacklist
- Le **password scadono** ogni N giorni (default: 90). L'ADMIN può forzare la scadenza immediata
- Il cambio di password aggiorna `passwordChangedAt` e ricalcola `passwordExpiresAt`
- Ogni cambio di ruolo viene registrato nell'Audit Log con snapshot prima/dopo

---

## Export GDPR

L'ADMIN può esportare tutti i dati personali di un utente in formato JSON conforme all'**Art. 20 GDPR** (diritto alla portabilità). L'export include:

- Profilo utente (username, email, ruolo, stato, date)
- Documenti caricati (con metadati e campi estratti)
- Messaggi chat con l'AI Assistant (ultimi 1.000)
- Feedback rilasciati su documenti
- Record di costo attribuiti all'utente
- Trail di audit (ultime 500 azioni)
