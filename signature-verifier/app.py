"""
DocuMind — Signature Verifier (Fase 2 Analisi Forense).

Microservizio di verifica della firma digitale dei PDF (PAdES) basato su pyHanko (MIT).
Livello A: verifica l'INTEGRITA' crittografica (il contenuto firmato non e' stato modificato)
ed estrae firmatario / data di firma / marca temporale, SENZA validare la catena su una
trust list ne' la revoca (nessuna rete). La validazione eIDAS completa (EU LOTL / Trusted
List AgID + OCSP/CRL) e la firma CAdES (.p7m) sono follow-up.

Non ha valore legale "qualificato" (quello richiede un servizio QTSP): e' una validazione
tecnica per il gate forense.
"""
import io
import os
import glob
import logging
from datetime import datetime, timezone
from functools import lru_cache

from asn1crypto import cms
from fastapi import FastAPI, UploadFile, File, Query, Form
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response, JSONResponse
from pyhanko.pdf_utils.reader import PdfFileReader
from pyhanko.pdf_utils.misc import PdfStrictReadError
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign.validation import validate_pdf_signature, validate_cms_signature
from pyhanko.sign import signers
from pyhanko.sign.fields import SigSeedSubFilter
from pyhanko.sign.timestamps import HTTPTimeStamper
from pyhanko.keys import load_certs_from_pemder
from pyhanko_certvalidator import ValidationContext

from qualified import get_validator
from imaging import analyze_image

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("signature-verifier")

# Al livello A (nessuna trust list) ogni firma logga "catena non fidata/self-signed":
# è atteso (trusted=false), quindi silenziamo questi logger interni per non sporcare i log.
logging.getLogger("pyhanko_certvalidator").setLevel(logging.ERROR)
logging.getLogger("pyhanko.sign.validation").setLevel(logging.ERROR)

app = FastAPI(title="DocuMind Signature Verifier", version="1.0")

# ── Trust store (livello B, eIDAS) ────────────────────────────────────────────
# Se TRUST_STORE_DIR contiene certificati CA (PEM/DER) — es. le CA qualificate dalla
# Trusted List AgID — la validazione verifica anche la CATENA (trusted=true) e, se
# TRUST_REVOCATION=soft|hard, la REVOCA (OCSP/CRL, richiede rete). Senza trust store →
# livello A (solo integrità + firmatario). Air-gap: snapshot dei certificati nella cartella.
# L'env è letta a runtime (testabile / aggiornabile dopo refresh della trust list).
@lru_cache(maxsize=4)
def _load_roots(trust_dir):
    if not trust_dir or not os.path.isdir(trust_dir):
        return ()
    paths = []
    for ext in ("*.pem", "*.crt", "*.cer", "*.der"):
        paths.extend(glob.glob(os.path.join(trust_dir, "**", ext), recursive=True))
    if not paths:
        return ()
    try:
        return tuple(load_certs_from_pemder(paths))
    except Exception:  # noqa: BLE001
        log.exception("Caricamento trust store fallito")
        return ()


def trust_roots():
    return _load_roots(os.environ.get("TRUST_STORE_DIR", "").strip())


def build_validation_context():
    """Ritorna (ValidationContext, level_b: bool)."""
    roots = trust_roots()
    if not roots:
        return ValidationContext(allow_fetching=False), False
    rev = os.environ.get("TRUST_REVOCATION", "off").strip().lower()
    if rev in ("soft", "hard"):
        mode = "hard-fail" if rev == "hard" else "soft-fail"
        return ValidationContext(trust_roots=list(roots), allow_fetching=True, revocation_mode=mode), True
    return ValidationContext(trust_roots=list(roots), allow_fetching=False, revocation_mode="soft-fail"), True


def _signer_name(cert):
    try:
        native = cert.subject.native
        return native.get("common_name") or native.get("organization_name") or cert.subject.human_friendly
    except Exception:
        try:
            return cert.subject.human_friendly
        except Exception:
            return None


def _iso(dt):
    if not dt:
        return None
    if isinstance(dt, datetime):
        try:
            return dt.astimezone(timezone.utc).isoformat()
        except Exception:
            return dt.isoformat()
    return str(dt)


def _open_pdf(data: bytes):
    """Apre il PDF in modalità rigorosa; se la struttura non la supera (tipico dei file
    ri-salvati da editor con revisioni incrementali) ripiega sulla lettura tollerante e
    restituisce il motivo, così la verifica dà un esito (non un ERROR generico)."""
    try:
        return PdfFileReader(io.BytesIO(data)), None
    except PdfStrictReadError as e:
        log.info("PDF non conforme in modalità strict, riprovo in modalità tollerante: %s", e)
        return PdfFileReader(io.BytesIO(data), strict=False), str(e)


def _verify_pdf(data: bytes):
    reader, structure_warning = _open_pdf(data)
    sigs = list(reader.embedded_signatures)
    if not sigs:
        res = {"signed": False, "format": "PDF", "signatures": [], "status": "UNSIGNED"}
        if structure_warning:
            res["structureWarning"] = structure_warning
        return res

    vc, level_b = build_validation_context()
    results = []
    any_invalid = False
    for s in sigs:
        try:
            st = validate_pdf_signature(s, vc)
            intact = bool(getattr(st, "intact", False))
            valid = bool(getattr(st, "valid", False))
            trusted = bool(getattr(st, "trusted", False))
            ts = getattr(st, "timestamp_validity", None)
            # Il certificato del firmatario sta sulla firma incorporata (EmbeddedPdfSignature).
            cert = getattr(s, "signer_cert", None)
            entry = {
                "intact": intact,
                "valid": valid,
                "trusted": trusted,
                "signer": _signer_name(cert) if cert is not None else None,
                "signingTime": _iso(getattr(st, "signer_reported_dt", None)),
                "timestampTime": _iso(getattr(ts, "timestamp", None)) if ts is not None else None,
                "coverage": str(getattr(st, "coverage", "") or ""),
            }
            if not (intact and valid):
                any_invalid = True
            results.append(entry)
        except Exception as e:  # noqa: BLE001
            any_invalid = True
            results.append({"intact": False, "valid": False, "trusted": False, "error": str(e)})

    res = {
        "signed": True,
        "format": "PAdES",
        "signatures": results,
        "validationLevel": "trusted-chain" if level_b else "technical",
        "status": "INVALID_SIGNATURE" if any_invalid else "VALID_SIGNATURE",
    }
    if structure_warning:
        res["structureWarning"] = structure_warning
    return res


def _first_cert(signed_data):
    try:
        for c in signed_data["certificates"]:
            if c.name == "certificate":
                return c.chosen
    except Exception:
        pass
    return None


def _verify_cms(data: bytes):
    """Verifica una firma CAdES (.p7m) enveloping — integrità + firmatario (livello A)."""
    try:
        ci = cms.ContentInfo.load(data)
    except Exception as e:  # noqa: BLE001
        return {"signed": False, "format": "unknown", "status": "ERROR", "error": f"CMS non parsabile: {e}", "signatures": []}
    if ci["content_type"].native != "signed_data":
        return {"signed": False, "format": "CAdES", "status": "UNSIGNED", "signatures": []}

    signed_data = ci["content"]
    vc, level_b = build_validation_context()
    try:
        status = validate_cms_signature(signed_data, validation_context=vc)
        intact = bool(getattr(status, "intact", False))
        valid = bool(getattr(status, "valid", False))
        trusted = bool(getattr(status, "trusted", False))
        cert = getattr(status, "signing_cert", None) or _first_cert(signed_data)
        ts = getattr(status, "timestamp_validity", None)
        entry = {
            "intact": intact, "valid": valid, "trusted": trusted,
            "signer": _signer_name(cert) if cert is not None else None,
            "signingTime": _iso(getattr(status, "signer_reported_dt", None)),
            "timestampTime": _iso(getattr(ts, "timestamp", None)) if ts is not None else None,
        }
        return {"signed": True, "format": "CAdES", "signatures": [entry],
                "validationLevel": "trusted-chain" if level_b else "technical",
                "status": "VALID_SIGNATURE" if (intact and valid) else "INVALID_SIGNATURE"}
    except Exception as e:  # noqa: BLE001
        # Firma non valida (digest non corrispondente, struttura alterata, …)
        return {"signed": True, "format": "CAdES", "status": "INVALID_SIGNATURE",
                "signatures": [{"intact": False, "valid": False, "trusted": False,
                                "signer": _signer_name(_first_cert(signed_data)), "error": str(e)}]}


# ── Firma PAdES (N+2) ──────────────────────────────────────────────────────────
# Firma avanzata PAdES con un certificato dell'ente (PKCS#12) + marca temporale TSA
# opzionale. Il cert è lato microservizio (SIGNING_CERT_PATH/PASSWORD); non lascia mai
# questo container. Non è una firma "qualificata" eIDAS (quella richiede un QTSP/HSM).
@lru_cache(maxsize=1)
def _load_signer(cert_path, cert_pwd):
    if not cert_path or not os.path.isfile(cert_path):
        return None
    try:
        return signers.SimpleSigner.load_pkcs12(
            pfx_file=cert_path,
            passphrase=cert_pwd.encode() if cert_pwd else None,
        )
    except Exception:  # noqa: BLE001
        log.exception("Caricamento certificato di firma fallito")
        return None


def _get_signer():
    return _load_signer(os.environ.get("SIGNING_CERT_PATH", "").strip(),
                        os.environ.get("SIGNING_CERT_PASSWORD", ""))


def _sign_pdf(data: bytes, field_name: str, reason, location):
    signer = _get_signer()
    if signer is None:
        raise RuntimeError("Certificato di firma non configurato")
    tsa = os.environ.get("SIGNING_TSA_URL", "").strip()
    timestamper = HTTPTimeStamper(tsa) if tsa else None
    try:
        w = IncrementalPdfFileWriter(io.BytesIO(data))
    except PdfStrictReadError as e:
        # PDF ri-salvato da editor con xref non conformi: si firma in modalità tollerante
        # (la firma copre comunque l'intero file così com'è).
        log.info("PDF non conforme in modalità strict, firmo in modalità tollerante: %s", e)
        w = IncrementalPdfFileWriter(io.BytesIO(data), strict=False)
    meta = signers.PdfSignatureMetadata(
        field_name=field_name or "Signature1",
        reason=reason or None,
        location=location or None,
        subfilter=SigSeedSubFilter.PADES,  # PAdES (ETSI), non Adobe-PKCS7
    )
    out = io.BytesIO()
    signers.sign_pdf(w, meta, signer=signer, timestamper=timestamper, output=out)
    return out.getvalue()


@app.get("/sign-config")
def sign_config():
    return {
        "configured": _get_signer() is not None,
        "tsa": bool(os.environ.get("SIGNING_TSA_URL", "").strip()),
    }


@app.post("/sign")
async def sign(
    file: UploadFile = File(...),
    reason: str = Form(None),
    location: str = Form(None),
    field_name: str = Form("Signature1"),
):
    if _get_signer() is None:
        return JSONResponse(status_code=503, content={"error": "Firma non configurata (SIGNING_CERT_PATH mancante o non valido)"})
    data = await file.read()
    try:
        signed = await run_in_threadpool(_sign_pdf, data, field_name, reason, location)
    except Exception as e:  # noqa: BLE001
        log.exception("sign failed")
        return JSONResponse(status_code=500, content={"error": str(e)})
    return Response(content=signed, media_type="application/pdf",
                    headers={"Content-Disposition": 'attachment; filename="signed.pdf"'})


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/trust")
def trust_status():
    roots = trust_roots()
    return {
        "trustStoreDir": os.environ.get("TRUST_STORE_DIR", "").strip() or None,
        "trustRootsLoaded": len(roots),
        "revocation": os.environ.get("TRUST_REVOCATION", "off").strip().lower(),
        "level": "trusted-chain" if roots else "technical",
    }


@app.get("/qualified")
def qualified_status():
    qv = get_validator()
    return {"provider": qv.name, "configured": qv.configured()}


@app.post("/image")
async def image(file: UploadFile = File(...), copymove: bool = Query(False)):
    """Forense immagine (Fase 3): EXIF + ELA + metadati + C2PA + quant + (opz.) copy-move."""
    data = await file.read()
    return await run_in_threadpool(analyze_image, data, copymove)


@app.post("/verify")
async def verify(file: UploadFile = File(...)):
    data = await file.read()
    name = (file.filename or "").lower()

    # CAdES (.p7m): firma CMS enveloping; altrimenti PAdES.
    # pyHanko valida in modo sincrono e usa asyncio.run() internamente → in un thread
    # (fuori dall'event loop di FastAPI), altrimenti "cannot be called from a running event loop".
    if name.endswith(".p7m"):
        result = await run_in_threadpool(_verify_cms, data)
    else:
        try:
            result = await run_in_threadpool(_verify_pdf, data)
        except Exception as e:  # noqa: BLE001
            log.exception("verify failed")
            result = {"signed": False, "format": "unknown", "status": "ERROR", "error": str(e)}

    # Validazione QUALIFICATA (QTSP, eIDAS Art. 33) — opzionale, informativa, valore legale.
    qv = get_validator()
    if qv.name != "none" and isinstance(result, dict) and result.get("signed"):
        try:
            result["qualified"] = await qv.validate(data, name)
        except Exception as e:  # noqa: BLE001
            result["qualified"] = {"enabled": True, "provider": qv.name, "status": "error", "note": str(e)}

    return result
