---
id: introduzione
title: Introduzione a DocuMind AI
section: Guida Generale
order: 1
keywords: introduzione, cos'è, ruoli, utenti, panoramica, accesso
---

# Introduzione a DocuMind AI

## Cos'è DocuMind AI

DocuMind AI è una piattaforma di **gestione e analisi documentale intelligente** pensata per la Pubblica Amministrazione italiana. Grazie all'integrazione con motori OCR e modelli linguistici avanzati (LLM), automatizza il riconoscimento, la classificazione e l'estrazione di informazioni da documenti amministrativi come fatture, contratti, determine, DURC, SAL e molti altri.

## Funzionalità principali

- **Workspaces** — un unico spazio operativo che unisce caricamento, catalogo ed elaborazione batch (vedi *Novità 4.0* più sotto)
- **Upload e anteprima documenti** — PDF, immagini (JPG, PNG, TIFF), Word e **fogli Excel** (.xlsx/.xlsm)
- **Pipeline di elaborazione automatica** — OCR → Classificazione → Estrazione campi → Validazione
- **Revisione assistita** — interfaccia di revisione con approvazione/rifiuto documentale
- **Elaborazione batch** — monitoraggio automatico di cartelle locali o Azure Blob Storage
- **AI Assistant** — chatbot RAG per interrogare l'archivio documentale in linguaggio naturale
- **Gestione utenti e catalogo** — organizzazione per Dipartimento, Progetto, Fascicolo e Tipologia
- **Compliance e audit** — controllo conformità e tracciabilità completa delle azioni

## Ruoli utente

| Ruolo | Cosa può fare |
|-------|--------------|
| **USER** | Carica documenti, visualizza i propri documenti, usa l'AI Assistant |
| **REVIEWER** | Tutto ciò che può fare USER + revisione e approvazione documenti |
| **ADMIN** | Accesso completo — configurazione, gestione utenti, batch, impostazioni |
| **AUDITOR** | Solo lettura — accesso al log di audit e ai report di compliance |

## Come accedere

L'URL di accesso include il nome del tenant, ad esempio:
```
http://localhost:3000/comune-milano/
```
Usa le credenziali fornite dall'amministratore. Al primo accesso potrebbe essere richiesto il cambio password.

## Novità 4.0 — Workspaces e ambiti

Da DocuMind 4.0 le tre aree storiche **Document Analyzer**, **Catalogo** e **Batch** confluiscono nell'area di lavoro **Workspaces**, governata da quattro **ambiti**. Aprendo Workspaces trovi:

- a sinistra il **navigatore d'ambito** (livello 2), con quattro sezioni: **Tutti i documenti**, **Open Space** (spazio libero, con le sue *aree*), **Per dipartimento e progetto** (il catalogo formale) e **Per tipologia** (le categorie);
- al centro il **banco di lavoro** con la lista dei documenti dell'ambito selezionato, il caricamento e le azioni;
- a destra, aprendo un documento, l'**Inspector** con dettaglio, campi estratti e tutte le azioni (riesegui, firma, esporta, assegna a catalogo o area, interrompi pipeline, riapri).

Scegliendo un ambito (un Progetto, un'Area, una Tipologia), il caricamento **eredita quell'ambito**: i documenti caricati vi vengono assegnati automaticamente.

La **creazione e gestione** degli ambiti (dipartimenti/progetti/fascicoli, aree dell'Open Space, tipologie) non vive più nel navigatore ma nella voce di menu **Definizione ambito**. L'**Elaborazione batch** è ora una voce di menu a sé.

## Struttura del menù

Il menu laterale (livello 1) è organizzato in sezioni:
- **Principale** — Analisi Forense, **Definizione ambito**, **Workspaces**, **Elaborazione batch**, Cestino
- **Analisi** — Dashboard, Revisione, Schema Explorer, Costi
- **Intelligence** — Ricerca semantica, AI Assistant
- **Governance** — Templates, Compliance, Registro Rischi, Audit Log
- **Sistema** — Impostazioni, Guida
