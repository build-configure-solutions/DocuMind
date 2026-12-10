---
id: assistant
title: AI Assistant
section: Intelligence
order: 5
keywords: assistant, AI, chat, domande, ricerca, RAG, documenti, interrogare, risposta, ultimo documento
---

# AI Assistant

## Cos'è l'AI Assistant

L'**AI Assistant** è un chatbot intelligente che ti permette di interrogare l'archivio documentale in linguaggio naturale. Utilizza la tecnologia RAG (Retrieval-Augmented Generation): cerca semanticamente i documenti pertinenti e costruisce la risposta basandosi sul loro contenuto reale.

Accedi da **AI Assistant** nel menu → sezione Intelligence.

## Cosa puoi chiedere

### Ricerca documenti
- *"Mostrami le fatture di Acme Srl degli ultimi 3 mesi"*
- *"Ci sono contratti con CIG 123456789?"*
- *"Quali documenti riguardano il progetto Restauro Palazzo?"*

### Analisi e confronto
- *"Confronta l'importo della fattura con il contratto corrispondente"*
- *"Il DURC è ancora valido alla data del mandato di pagamento?"*
- *"Ci sono anomalie nei documenti del dipartimento Lavori Pubblici?"*

### Documenti recenti
- *"Descrivimi l'ultimo documento caricato"*
- *"Cosa ho caricato oggi?"*
- *"Mostrami i 3 documenti più recenti"*

### Stato elaborazione
- *"Quali documenti sono in attesa di revisione?"*
- *"Quante fatture sono state approvate questo mese?"*

## Come funziona

1. La domanda viene **analizzata** per estrarne l'intento
2. Il sistema cerca semanticamente i **chunk rilevanti** nell'archivio
3. I documenti più pertinenti vengono **iniettati come contesto** nell'LLM
4. L'LLM genera una risposta **citando le fonti** (nome documento, categoria, data)

## Provider LLM

Puoi selezionare il provider LLM da usare per la sessione (dipende da quelli configurati in Impostazioni):
- **Claude** (Azure AI Foundry) — raccomandato per analisi complesse
- **OpenAI** (Azure OpenAI) — ottimo per sintesi e confronti
- **Ollama** — locale, gratuito, adatto per interrogazioni semplici

## Sessioni e storico

Ogni conversazione è salvata come **sessione**. Puoi:
- Tornare a una sessione precedente dal selettore in alto
- Eliminare una sessione con il tasto cestino
- Iniziare una nuova conversazione con **Nuova Sessione**

## Limitazioni

- L'assistant risponde **solo** in base ai documenti caricati nell'archivio. Non inventa dati.
- Se l'informazione non è disponibile, lo dichiara esplicitamente.
- Per documenti non ancora elaborati (status UPLOADED/PROCESSING), il contenuto potrebbe non essere ancora disponibile per la ricerca.
