# Sicurezza

## Segnalare una vulnerabilità

**Non aprire una issue pubblica** per le vulnerabilità di sicurezza.

Usa la funzione **"Report a vulnerability"** di GitHub (scheda *Security* del repository,
*Private vulnerability reporting*) oppure scrivi a <becsolutions@outlook.it>.

Indica, se possibile:
- versione (o commit) di DocuMind;
- descrizione del problema e impatto;
- passi per riprodurlo;
- eventuali proposte di correzione.

Riceverai una conferma di ricezione entro 5 giorni lavorativi. Concorderemo con te i tempi
di pubblicazione della correzione e il riconoscimento della segnalazione.

## Versioni supportate

Le correzioni di sicurezza sono rilasciate sull'ultima versione minore della linea corrente.

## Buone pratiche di installazione

- Non usare mai i valori di esempio di `.env.example` per password, `JWT_SECRET` e chiavi.
- Cambia la password del SuperAdmin al primo accesso (è obbligatorio).
- Esponi su Internet solo il frontend, dietro HTTPS; database, Redis e servizi interni
  devono restare sulla rete interna.
- Attiva la cifratura dei documenti a riposo (`STORAGE_ENCRYPTION_ENABLED=true`).
