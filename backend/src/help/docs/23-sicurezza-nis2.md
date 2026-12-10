---
id: sicurezza-nis2
title: Sicurezza e NIS2
section: Sistema
order: 23
keywords: NIS2, sicurezza, cifratura, crittografia, riposo, encryption, AES, KEK, chiave, SIEM, Sentinel, Elastic, Wazuh, syslog, ACN, notifica, incidente, 72 ore, 24 ore, art 23, categorie, policy, risk assessment, DPIA, conformità
---

# Sicurezza e NIS2

DocuMind include funzioni a supporto dell'adeguamento alla Direttiva **NIS2** (D.lgs. 138/2024). Sono **opzionali** e quasi tutte disattivate di default: si attivano via configurazione, senza impatto sugli ambienti esistenti finché non vengono abilitate.

---

## Cifratura dei dati a riposo

Protegge i documenti e i dati sensibili **a riposo** (su disco/storage e nel database), a livello applicativo: il backend di storage (filesystem, MinIO, Azure) e il DB non vedono mai il contenuto in chiaro.

- **File**: ogni documento è cifrato con **AES-256-GCM** (envelope: una chiave per-file protetta da una master key). Vale per i backend `local`, `s3` e `azure`, e anche per il PDF firmato e i risultati OCR.
- **Campi sensibili nel database**: testo integrale e risultati di validazione/qualità/forense vengono cifrati in modo **trasparente** (l'applicazione continua a vederli in chiaro).

**Attivazione**: `STORAGE_ENCRYPTION_ENABLED=true` + una **master key (KEK)** a 256 bit base64 in `STORAGE_ENCRYPTION_KEY` (genera con `openssl rand -base64 32`).

> ⚠️ **La master key è l'unico segreto che protegge i dati: perderla significa perdere l'accesso ai file.** Conservala fuori banda (secret manager / backup offline), mai nel repository. Per cifrare un archivio già esistente c'è lo script `encrypt-existing-files.mjs`.

I documenti caricati **prima** dell'attivazione restano leggibili (la cifratura riconosce automaticamente i file già in chiaro).

---

## Audit Log a prova di manomissione

Oltre all'immutabilità (nessun UPDATE/DELETE), l'Audit Log è **tamper-evident**: ogni voce è concatenata in una **catena di hash**. Qualsiasi alterazione — anche fatta direttamente sul database — viene **rilevata** dalla verifica della catena. Vedi la guida **Audit Log**.

---

## Connettore SIEM

Inoltra in tempo reale gli **eventi di audit** a un SIEM esterno (**Microsoft Sentinel, Elastic, Wazuh**, …) in formato ECS, per il monitoraggio di sicurezza.

- Trasporti: **HTTP** (collector/HEC) o **syslog** (RFC5424, UDP/TCP).
- **Fire-and-forget e tollerante**: un SIEM irraggiungibile non blocca né rallenta l'applicazione.
- **Attivazione**: `SIEM_ENABLED=true` + `SIEM_TRANSPORT` (`http`|`syslog`) e i relativi parametri (`SIEM_HTTP_URL` / `SIEM_SYSLOG_HOST`…).

---

## Pre-notifica ACN (notifica incidenti)

A partire da un documento di categoria **Incident Report**, DocuMind produce un **payload strutturato e validato** per la notifica ad **ACN** (NIS2 art. 23), con il calcolo delle **scadenze**: preavviso **24h**, notifica **72h**, relazione finale **1 mese** dalla data di rilevamento.

DocuMind **non invia** la notifica (il portale ACN è esterno): prepara il contenuto completo e ne segnala l'eventuale **incompletezza** (es. sistemi coinvolti o data di rilevamento mancanti), riducendo il rischio di notifiche incomplete. Disponibile via API `GET /api/acn/incident/:id/export` (ruoli ADMIN/REVIEWER/AUDITOR); l'export è tracciato in audit come `ACN_EXPORT`.

---

## Categorie documentali NIS2

Lo **skill pack NIS2** aggiunge categorie dedicate ai documenti di sicurezza, con estrazione strutturata e regole di compliance. Oltre alle categorie di base (*Policy/Procedura di sicurezza*, *Risk Assessment / Registro dei rischi*, *Nomina ruolo sicurezza (CISO/RTD/DPO)*, *Incident Report*, *Piano di continuità (BCP/DRP)*, *Questionario sicurezza fornitore*, *Certificazione ISO*, *DPA / Accordo trattamento dati*, *Piano/Attestato formazione*), sono disponibili **policy specifiche** e altri tipi documentali:

- **Policy specifiche**: *Access Control*, *Asset Management*, *Backup & Recovery*, *Secure SDLC*, *Physical & Environmental Security*, *IT Acceptable Use (AUP)*, *Cryptography Standard*, *Risk Management Policy*. Hanno priorità su *Policy/Procedura di sicurezza* (catch-all) quando l'oggetto è specifico.
- **Nomine e valutazioni**: *Nomina Referente NIS2* (punto di contatto verso l'ACN), *Vendor Risk Assessment (TPRM)*, *Questionario Sicurezza SAQ* (autovalutazione), *Cyber Insurance Policy*.
- **Governance & GDPR**: *Whistleblowing Policy*, *Codice di Condotta/Etico*, *DPIA (art. 35 GDPR)*; la *Nomina Responsabile del Trattamento* copre l'art. 28 GDPR.

Si combinano con le regole compliance per il monitoraggio documentale (vedi guide **Compliance** e **Templates**).

---

## In sintesi: cosa attivare

| Funzione | Variabile principale | Default |
|---|---|---|
| Cifratura a riposo | `STORAGE_ENCRYPTION_ENABLED` (+ `STORAGE_ENCRYPTION_KEY`) | off |
| Connettore SIEM | `SIEM_ENABLED` (+ trasporto) | off |
| Firma digitale | cert sul `signature-verifier` (vedi **Firma digitale**) | off |
| Analisi forense | impostazioni tenant (vedi **Analisi Forense**) | off |
| Allineamento DB al boot | `RUN_TENANT_MIGRATIONS` | off (on in on-prem) |
