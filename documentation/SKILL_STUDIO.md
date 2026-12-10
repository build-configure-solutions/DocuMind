# Skill Studio — guida vendor

Lo **Skill Studio** è un tab del **vendor-tool** (`:4001`) per creare, testare e
"sigillare" gli **skill** di DocuMind: le categorie di documento e i prompt di
classificazione/estrazione. Serve per aggiungere nuove tipologie di documento o per
adattare DocuMind alla PA di un altro Paese (es. **DocuMind Romania**), senza scrivere
codice a mano.

## Concetti

- **Skill**: i prompt LLM che guidano la pipeline. Sono file Markdown:
  - `classify/classify.md` — classifica il documento in una categoria
  - `extract/<categoria>.md` — estrae i campi per quella categoria
  - più il **PA context** (`{{paContext}}`) iniettato negli skill
- **Categoria**: una tipologia di documento (`id`, etichetta, icona, area, flag *extract*).
  Le categorie sono la "single source of truth" in `skills/pack/categories.generated.js`,
  consumata sia dal classificatore sia dall'estrattore.
- **Pack**: un insieme coerente *locale + categorie + skill* (es. "PA Italia" `it-IT`,
  "PA Romania" `ro-RO`). È l'unità che si autora, si testa, si esporta e si bakeizza
  in un'immagine.

## Flusso di lavoro

1. **Parti da un pack**. Apri *Skill Studio* → **"Rigenera PA Italia dai file"** crea il
   pack di default leggendo gli skill correnti. Da lì:
   - **clona/crea** un nuovo pack (es. locale `ro-RO`, nome "PA Romania"), oppure
   - **importa** un pack JSON ricevuto da un altro ambiente.
2. **Definisci le categorie**. Nella tabella categorie aggiungi/modifica/elimina le
   tipologie (id, etichetta, icona, area, flag *extract*). Il flag *extract* indica se
   la categoria ha uno skill di estrazione dedicato (altrimenti ricade su `extract/altro`).
3. **Scrivi gli skill**. Nel pannello *Skill (prompt)*:
   - **Classify** — il prompt di classificazione (usa `{{categoriesList}}` per la lista
     categorie iniettata a runtime e `{{paContext}}`)
   - **PA Context** — il contesto condiviso `{{paContext}}`
   - **Extract** — il prompt di estrazione per ciascuna categoria
   Gli **Avvisi di coerenza** segnalano categorie con flag *extract* ma senza skill,
   id duplicati, classify senza `{{categoriesList}}`, ecc.
4. **Testa** (pannello *Test (sandbox)*). Incolla il testo di un documento campione:
   - **Anteprima prompt** mostra i prompt assemblati (nessuna chiamata LLM)
   - **Esegui test** esegue *davvero* classify + extract con il provider scelto
     (serve una API key) — usa lo **stesso codice** della pipeline DocuMind, quindi il
     risultato è fedele.
   Itera sugli skill finché classificazione ed estrazione sono corrette.
5. **Genera nel repo**. **"Genera nel repo"** compila il pack negli artefatti sorgente
   (`categories.generated.js`, `paContext.generated.js`, `classify.md`, `extract/*.md`).
6. **Builda l'edizione**. **commit** dei file generati → **"Build Images"** (tab *Build &
   Export*): la build copia gli skill e bundla le costanti → immagine con il pack attivo.
   Poi **"Export Air-Gapped"** per il pacchetto consegnabile.

## Distribuzione dei pack

- **Esporta** un pack come `documind-pack-<locale>.json` (pulsante *Esporta* nel dettaglio).
- **Importa** lo stesso file in un altro ambiente (pulsante *Importa pack*). Il file è
  portabile e contiene categorie + skill + PA context.

## Note

- Il **golden/default** è "PA Italia": `seed-default` è idempotente (non duplica).
- La build bakeizza **un pack attivo** per immagine (modello build-time). Un'immagine
  "PA Romania" contiene gli skill rumeni come default. Il multi-locale a runtime (più
  Paesi nella stessa immagine, selezionabili per tenant) è un'evoluzione futura.
- Gli override **per-tenant** dei prompt di estrazione (`DocumentTemplate.promptTemplate`,
  dal pannello tenant) continuano a prevalere sugli skill del pack.
- `generate-skill-pack` è **idempotente** e byte-stabile sugli `.md`: rigenerare un pack
  invariato non produce diff spuri.
