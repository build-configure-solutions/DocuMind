# Signature Verifier / Signer — DocuMind (Analisi Forense Fase 2 + Firma N+2)

Microservizio di **verifica** e **firma** digitale PDF (**PAdES**) basato su **pyHanko** (MIT).
Chiamato dal backend via `SIGNATURE_VERIFIER_URL` (forense → `/verify`, firma → `/sign`).

## Cosa fa
- **Livello A** (default): verifica l'**integrità** crittografica (contenuto non alterato dopo la firma)
  + estrae **firmatario**, **data**, **marca temporale**. `trusted=false`.
- **Livello B** (se `TRUST_STORE_DIR` contiene CA qualificate): valida anche la **catena** dei certificati
  (`trusted=true`) e, con `TRUST_REVOCATION=soft|hard`, la **revoca** (OCSP/CRL, richiede rete).
- Formati: **PAdES** (PDF firmati) e **CAdES** (`.p7m`).
- **Non** ha valore legale "qualificato" (eIDAS Art. 33 → servizio QTSP).

## Configurazione (env)
- `TRUST_STORE_DIR` — cartella con CA qualificate (PEM/DER). Vuota/assente → livello A.
- `TRUST_REVOCATION` — `off` (default) | `soft` | `hard` (soft/hard = controllo revoca online).
- **Firma** (`/sign`): `SIGNING_CERT_PATH` (.p12 montato), `SIGNING_CERT_PASSWORD`,
  `SIGNING_TSA_URL` (opzionale, RFC3161 → marca temporale PAdES-T). Senza cert, `/sign` → 503.

## Firma PAdES (`/sign`)
Firma **avanzata** con un certificato dell'ente in PKCS#12 (non "qualificata" eIDAS).
Cert di test per lo sviluppo:
```bash
python gen_test_cert.py firma-test.p12 test
# poi: SIGNING_CERT_PATH=/certs/firma-test.p12  SIGNING_CERT_PASSWORD=test
```

## API
- `GET /health` → `{ "status": "ok" }`
- `GET /sign-config` → `{ "configured": true|false, "tsa": true|false }`
- `POST /sign` (multipart `file` + opz. `reason`, `location`, `field_name`) → **PDF firmato** (binario), o 503 se cert non configurato.
- `POST /verify` (multipart `file`) → 
  ```json
  {
    "signed": true,
    "format": "PAdES",
    "status": "VALID_SIGNATURE | INVALID_SIGNATURE | UNSIGNED | UNVERIFIED | ERROR",
    "signatures": [
      { "intact": true, "valid": true, "trusted": false,
        "signer": "Mario Rossi", "signingTime": "2026-01-01T10:00:00+00:00",
        "timestampTime": null, "coverage": "ENTIRE_FILE" }
    ]
  }
  ```

## Esecuzione
```bash
docker build -t documind-signature-verifier .
docker run -p 8000:8000 documind-signature-verifier
curl -F file=@documento-firmato.pdf http://localhost:8000/verify
```
