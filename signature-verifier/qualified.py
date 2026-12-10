"""
Validazione QUALIFICATA della firma (eIDAS Art. 33) tramite un servizio QTSP.

PREDISPOSTO ma non integrato: l'attivazione reale richiede contratto + credenziali di un
QTSP (Aruba/InfoCert/Namirial/Intesi…). Qui c'è l'astrazione pluggable + uno stub:
- QTSP_PROVIDER=none (default)  → disabilitato (nessun campo `qualified` nella risposta).
- QTSP_PROVIDER=<nome> + QTSP_API_URL/QTSP_API_KEY mancanti → status "not_configured".
- QTSP_PROVIDER=<nome> configurato → status "not_implemented" finché non si implementa
  la chiamata specifica del provider in HttpQtspValidator.validate().

A differenza della validazione tecnica/trust-list, l'esito qualificato ha **valore legale**.
"""
import os


class QualifiedValidator:
    name = "none"

    def configured(self) -> bool:
        return False

    async def validate(self, data: bytes, filename: str) -> dict:
        return {"enabled": False}


class NoneValidator(QualifiedValidator):
    name = "none"


class HttpQtspValidator(QualifiedValidator):
    """Stub per un servizio di validazione qualificata QTSP via HTTP.

    Per integrare un QTSP reale: implementare la chiamata in `validate()` secondo il
    formato richiesta/risposta del provider (autenticazione con QTSP_API_KEY verso
    QTSP_API_URL) e mappare l'esito in {status, signer, signingTime, qualified: bool, ...}.
    """

    def __init__(self, name: str):
        self.name = name

    @property
    def url(self) -> str:
        return os.environ.get("QTSP_API_URL", "").strip()

    @property
    def key(self) -> str:
        return os.environ.get("QTSP_API_KEY", "").strip()

    def configured(self) -> bool:
        return bool(self.url and self.key)

    async def validate(self, data: bytes, filename: str) -> dict:
        if not self.configured():
            return {
                "enabled": True, "provider": self.name, "status": "not_configured",
                "note": "Provider QTSP selezionato ma endpoint/credenziali mancanti (QTSP_API_URL / QTSP_API_KEY).",
            }
        # TODO: implementare la chiamata API specifica del QTSP (formato proprietario).
        #   async with httpx.AsyncClient() as c:
        #       r = await c.post(self.url, headers={"Authorization": f"Bearer {self.key}"}, files={"file": (filename, data)})
        #   ... mappare r.json() in {status, signer, signingTime, qualified: True/False}
        return {
            "enabled": True, "provider": self.name, "status": "not_implemented",
            "note": f"Integrazione API del QTSP '{self.name}' da implementare (predisposta).",
        }


def get_validator() -> QualifiedValidator:
    provider = os.environ.get("QTSP_PROVIDER", "none").strip().lower()
    if not provider or provider == "none":
        return NoneValidator()
    return HttpQtspValidator(provider)
