# Trust store eIDAS — Analisi Forense (Fase 2, livello B)

Cartella montata in sola lettura nel microservizio `signature-verifier` (`/trust`).

Se contiene **certificati CA qualificate** (file `.pem` / `.crt` / `.cer` / `.der`), la verifica
della firma controlla anche la **catena dei certificati** (`trusted=true` per i firmatari le cui
CA sono qui) e, con `TRUST_REVOCATION=soft|hard`, la **revoca** (OCSP/CRL, richiede rete).

**Cartella vuota → livello A** (solo integrità + firmatario, `trusted=false`). Nessun errore.

## Come popolarla
- **Manuale**: copia qui i certificati delle CA qualificate (es. dalla Trusted List **AgID**).
- **Automatico**: `python signature-verifier/fetch_trustlist.py` (scarica la TL AgID ed estrae le CA).
  In **air-gap**: esegui lo script quando sei online e versiona/copia lo snapshot risultante.

Dopo aver aggiornato i certificati, riavvia il container `signature-verifier`.

> Nota: è una validazione **tecnica** della catena, non ha valore legale "qualificato"
> (eIDAS Art. 33 → servizio QTSP).
