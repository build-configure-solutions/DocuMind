"""
Popola il trust store con i certificati CA della Trusted List AgID (eIDAS).

Scarica la TL italiana (XML ETSI TS 119 612 / Reg. UE 2015/1505), estrae i certificati
X.509 dei servizi fiduciari qualificati e li scrive come .der nella cartella di destinazione.

Uso:   python fetch_trustlist.py [OUTPUT_DIR]
Env:   TRUST_LIST_URL (default TL AgID), TRUST_STORE_DIR (default /trust)

In un container con il trust store in SOLA LETTURA, eseguire in un container effimero rw:
   docker run --rm -v ./trust-store:/out documind-signature-verifier python fetch_trustlist.py /out

⚠️ Limite noto: NON verifica la firma XAdES della TL stessa (hardening futuro: validarla
contro la EU LOTL). In air-gap: esegui online e versiona/copia lo snapshot risultante.
"""
import sys
import os
import base64
import hashlib
import xml.etree.ElementTree as ET
import httpx

TL_URL = os.environ.get("TRUST_LIST_URL", "https://eidas.agid.gov.it/TL/TSL-IT.xml")
NS = "{http://uri.etsi.org/02231/v2#}"


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.environ.get("TRUST_STORE_DIR", "/trust")
    os.makedirs(out, exist_ok=True)

    print(f"Scarico la Trusted List: {TL_URL}")
    resp = httpx.get(TL_URL, timeout=60, follow_redirects=True)
    resp.raise_for_status()

    root = ET.fromstring(resp.content)
    written = 0
    seen = set()
    for el in root.iter(f"{NS}X509Certificate"):
        b64 = "".join((el.text or "").split())
        if not b64:
            continue
        try:
            der = base64.b64decode(b64)
        except Exception:  # noqa: BLE001
            continue
        h = hashlib.sha1(der).hexdigest()
        if h in seen:
            continue
        seen.add(h)
        with open(os.path.join(out, f"{h}.der"), "wb") as f:
            f.write(der)
        written += 1

    print(f"Scritti {written} certificati CA in {out}")
    print("Riavvia il container signature-verifier per ricaricare il trust store.")


if __name__ == "__main__":
    main()
