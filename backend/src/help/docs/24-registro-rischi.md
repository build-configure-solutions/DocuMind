---
id: registro-rischi
title: Registro dei Rischi (GRC)
section: Sistema
order: 24
keywords: rischio, rischi, registro, GRC, risk register, risk assessment, probabilità, impatto, residuo, inerente, controlli, mitigazioni, revisione, owner, responsabile, NIS2, ISO 27005, matrice, governance
---

# Registro dei Rischi (GRC-lite)

Il **Registro dei Rischi** gestisce il **ciclo di vita** dei rischi di sicurezza e organizzativi (NIS2 art. 21): identificazione, valutazione (probabilità × impatto), controlli/mitigazioni, **rischio residuo** e **scadenze di revisione**.

> È un modulo **GRC-lite**: governa la documentazione e il ciclo di vita del rischio. Non è un motore di risk scoring dinamico né un GRC completo.

---

## Accesso

Menu laterale → **Registro Rischi** (sezione Governance). Lettura per **ADMIN, REVIEWER, AUDITOR**; creazione/modifica per **ADMIN, REVIEWER**; eliminazione per **ADMIN**.

---

## Valutazione del rischio (matrice 4×4)

Ogni rischio ha **probabilità** e **impatto** su scala **1-4** (Basso/Medio/Alto/Critico). Il **livello** si calcola dal punteggio = probabilità × impatto:

| Punteggio | Livello |
|---|---|
| 1-3 | **BASSO** |
| 4-6 | **MEDIO** |
| 8-9 | **ALTO** |
| 12-16 | **CRITICO** |

- **Rischio inerente**: il livello prima dei controlli (probabilità e impatto "lordi").
- **Rischio residuo**: il livello dopo i controlli — si valorizzano probabilità e impatto **residui**. La tabella mostra entrambi, evidenziando la riduzione ottenuta con le mitigazioni.

---

## Campi di un rischio

| Campo | Descrizione |
|---|---|
| **Codice** | Riferimento leggibile (es. `R-001`) |
| **Titolo / Descrizione** | Cosa è il rischio |
| **Area / dominio** | Ambito (es. supply chain, governance, continuità…) |
| **Probabilità / Impatto** | Valutazione inerente (1-4) → livello inerente |
| **Controlli / mitigazioni** | Misure adottate (testo) |
| **Documenti collegati** | Documenti caricati che fanno da evidenza dei controlli (policy, attestati, certificazioni…) |
| **Probabilità / Impatto residui** | Valutazione dopo i controlli → livello residuo |
| **Responsabile** | Chi è owner del rischio (nome o ruolo, es. CISO) |
| **Stato** | Aperto / Mitigato / Accettato / Chiuso |
| **Prossima revisione** | Data della prossima rivalutazione; se scaduta, è evidenziata in rosso |

---

## Revisioni

NIS2 richiede un approccio al rischio **aggiornato**. Imposta una **data di prossima revisione**: i rischi con revisione scaduta (e non chiusi) sono evidenziati e contati nel riquadro **Revisioni scadute** in cima alla pagina.

---

## Tracciabilità

Creazione, modifica ed eliminazione di un rischio sono registrate nell'**Audit Log** (`RISK_CREATE`, `RISK_UPDATE`, `RISK_DELETE`).

---

## Documenti collegati (evidenza dei controlli)

Nella scheda di un rischio puoi **collegare documenti** già caricati in DocuMind (policy di sicurezza, attestati, certificazioni, report…) come **evidenza** delle misure adottate:

- nella modale del rischio, cerca un documento per nome e aggiungilo; i documenti collegati appaiono come "chip" rimovibili;
- nella tabella, un'icona 📎 con il conteggio segnala quanti documenti sono collegati a ciascun rischio;
- alla rimozione di un documento dal sistema, il collegamento "pendente" viene semplicemente ignorato (i documenti inesistenti non sono mostrati).

Così la valutazione del rischio resta **tracciabile alle evidenze documentali**, riusando il resto di DocuMind.
