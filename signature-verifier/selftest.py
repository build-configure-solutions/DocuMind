"""
Smoke-test auto-contenuto del signature-verifier.
Genera un PDF minimo, lo firma (cert self-signed) e verifica i tre casi.
Eseguire nel container:  docker exec <container> python /app/selftest.py
"""
import io
import os
import tempfile
from datetime import datetime, timezone, timedelta
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs7, Encoding
from asn1crypto import x509 as asn1_x509, keys as asn1_keys
from pyhanko.pdf_utils.incremental_writer import IncrementalPdfFileWriter
from pyhanko.sign import signers
from pyhanko_certvalidator.registry import SimpleCertificateStore
from fastapi.testclient import TestClient
from PIL import Image
from app import app

client = TestClient(app)


def verify(data, filename="document.pdf"):
    """Verifica via l'endpoint HTTP reale (cattura anche i bug di contesto async)."""
    r = client.post("/verify", files={"file": (filename, data, "application/pdf")})
    r.raise_for_status()
    return r.json()


def verify_image(data, filename="scan.jpg", copy_move=False):
    url = "/image?copymove=1" if copy_move else "/image"
    r = client.post(url, files={"file": (filename, data, "image/jpeg")})
    r.raise_for_status()
    return r.json()


def minimal_pdf() -> bytes:
    content = "BT /F1 18 Tf 72 720 Td (Documento di test firma) Tj ET"
    objs = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
        f"<< /Length {len(content)} >>\nstream\n{content}\nendstream",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    pdf = "%PDF-1.7\n"
    offsets = [0]
    for i, o in enumerate(objs, start=1):
        offsets.append(len(pdf))
        pdf += f"{i} 0 obj\n{o}\nendobj\n"
    xref_at = len(pdf)
    n = len(objs) + 1
    pdf += f"xref\n0 {n}\n0000000000 65535 f\r\n"
    for i in range(1, n):
        pdf += f"{offsets[i]:010d} 00000 n\r\n"
    pdf += f"trailer\n<< /Size {n} /Root 1 0 R >>\nstartxref\n{xref_at}\n%%EOF\n"
    return pdf.encode("latin1")


def make_signer():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, u"Mario Rossi Test")])
    cert = (x509.CertificateBuilder()
            .subject_name(name).issuer_name(name)
            .public_key(key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(datetime.now(timezone.utc) - timedelta(days=1))
            .not_valid_after(datetime.now(timezone.utc) + timedelta(days=365))
            .sign(key, hashes.SHA256()))
    return signers.SimpleSigner(
        signing_cert=asn1_x509.Certificate.load(cert.public_bytes(serialization.Encoding.DER)),
        signing_key=asn1_keys.PrivateKeyInfo.load(key.private_bytes(
            serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())),
        cert_registry=SimpleCertificateStore(),
    )


def make_chain_signer():
    """Root CA → leaf firmatario. Ritorna (signer pyHanko sul leaf, root in PEM)."""
    root_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    root_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, u"Test Root CA")])
    root = (x509.CertificateBuilder().subject_name(root_name).issuer_name(root_name)
            .public_key(root_key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(datetime.now(timezone.utc) - timedelta(days=1))
            .not_valid_after(datetime.now(timezone.utc) + timedelta(days=3650))
            .add_extension(x509.BasicConstraints(ca=True, path_length=None), critical=True)
            .add_extension(x509.KeyUsage(digital_signature=False, content_commitment=False, key_encipherment=False,
                                         data_encipherment=False, key_agreement=False, key_cert_sign=True,
                                         crl_sign=True, encipher_only=False, decipher_only=False), critical=True)
            .add_extension(x509.SubjectKeyIdentifier.from_public_key(root_key.public_key()), critical=False)
            .sign(root_key, hashes.SHA256()))
    leaf_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    leaf_name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, u"Firmatario Qualificato")])
    leaf = (x509.CertificateBuilder().subject_name(leaf_name).issuer_name(root_name)
            .public_key(leaf_key.public_key()).serial_number(x509.random_serial_number())
            .not_valid_before(datetime.now(timezone.utc) - timedelta(days=1))
            .not_valid_after(datetime.now(timezone.utc) + timedelta(days=365))
            .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
            .add_extension(x509.KeyUsage(digital_signature=True, content_commitment=True, key_encipherment=False,
                                         data_encipherment=False, key_agreement=False, key_cert_sign=False,
                                         crl_sign=False, encipher_only=False, decipher_only=False), critical=True)
            .add_extension(x509.AuthorityKeyIdentifier.from_issuer_public_key(root_key.public_key()), critical=False)
            .sign(root_key, hashes.SHA256()))
    signer = signers.SimpleSigner(
        signing_cert=asn1_x509.Certificate.load(leaf.public_bytes(serialization.Encoding.DER)),
        signing_key=asn1_keys.PrivateKeyInfo.load(leaf_key.private_bytes(
            serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())),
        cert_registry=SimpleCertificateStore(),
    )
    return signer, root.public_bytes(serialization.Encoding.PEM)


def main():
    base = minimal_pdf()
    assert verify(base)["status"] == "UNSIGNED", "PDF non firmato deve essere UNSIGNED"

    w = IncrementalPdfFileWriter(io.BytesIO(base))
    signed = signers.sign_pdf(w, signers.PdfSignatureMetadata(field_name="Signature1"), signer=make_signer()).getvalue()
    r = verify(signed)
    assert r["status"] == "VALID_SIGNATURE" and r["signatures"][0]["intact"], r
    assert r["signatures"][0]["signer"], "firmatario non estratto"

    tampered = bytearray(signed)
    tampered[200] ^= 0xFF
    rt = verify(bytes(tampered))
    assert rt["status"] == "INVALID_SIGNATURE" and not rt["signatures"][0]["intact"], rt

    # CAdES .p7m (CMS enveloping)
    ck = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    cn = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, u"Giulia Bianchi")])
    cc = (x509.CertificateBuilder().subject_name(cn).issuer_name(cn)
          .public_key(ck.public_key()).serial_number(x509.random_serial_number())
          .not_valid_before(datetime.now(timezone.utc) - timedelta(days=1))
          .not_valid_after(datetime.now(timezone.utc) + timedelta(days=365))
          .sign(ck, hashes.SHA256()))
    p7m = (pkcs7.PKCS7SignatureBuilder()
           .set_data(b"Determina di aggiudicazione - contenuto firmato CAdES")
           .add_signer(cc, ck, hashes.SHA256())
           .sign(Encoding.DER, []))
    rc = verify(p7m, filename="documento.p7m")
    assert rc["status"] == "VALID_SIGNATURE" and rc["signatures"][0]["intact"], rc

    # Trust-list / livello B: catena leaf→root con root come trust anchor → trusted=true.
    chain_signer, root_pem = make_chain_signer()
    w2 = IncrementalPdfFileWriter(io.BytesIO(minimal_pdf()))
    signed_chain = signers.sign_pdf(w2, signers.PdfSignatureMetadata(field_name="Signature1"), signer=chain_signer).getvalue()
    td = tempfile.mkdtemp()
    with open(os.path.join(td, "root.pem"), "wb") as f:
        f.write(root_pem)
    os.environ["TRUST_STORE_DIR"] = td
    try:
        rb = verify(signed_chain)
        assert rb.get("validationLevel") == "trusted-chain", rb
        assert rb["signatures"][0]["trusted"] is True, rb
        os.environ["TRUST_STORE_DIR"] = ""
        ra = verify(signed_chain)
        assert ra["signatures"][0]["trusted"] is False, ra
    finally:
        os.environ["TRUST_STORE_DIR"] = ""

    # QTSP (predisposto): default off → nessun campo `qualified`; provider selezionato senza
    # credenziali → not_configured.
    os.environ.pop("QTSP_PROVIDER", None)
    assert "qualified" not in verify(signed), "QTSP off non deve aggiungere 'qualified'"
    os.environ["QTSP_PROVIDER"] = "testqtsp"
    try:
        rq = verify(signed)
        assert rq["qualified"]["status"] == "not_configured", rq
    finally:
        os.environ.pop("QTSP_PROVIDER", None)

    # Fase 3 immagine: EXIF con software di fotoritocco → warning.
    im = Image.new("RGB", (64, 64), (210, 210, 210))
    exif = Image.Exif()
    exif[0x0131] = "Adobe Photoshop 25.0"  # Software
    ibuf = io.BytesIO()
    im.save(ibuf, "JPEG", exif=exif)
    ri = verify_image(ibuf.getvalue())
    assert ri["status"] == "WARNING" and any(f["code"] == "image_editor" for f in ri["findings"]), ri

    # Thumbnail EXIF non corrispondente all'immagine → warning (segnale solido)
    import numpy as _np
    import piexif as _pe
    main_img = Image.fromarray(_np.tile(_np.linspace(0, 255, 200, dtype=_np.uint8), (200, 1))).convert("RGB")
    thumb_img = Image.fromarray(_np.tile(_np.linspace(255, 0, 160, dtype=_np.uint8), (120, 1))).convert("RGB")
    tb = io.BytesIO(); thumb_img.save(tb, "JPEG")
    exif_bytes = _pe.dump({"0th": {}, "Exif": {}, "1st": {}, "thumbnail": tb.getvalue()})
    mb = io.BytesIO(); main_img.save(mb, "JPEG", exif=exif_bytes)
    rt = verify_image(mb.getvalue())
    assert any(f["code"] == "thumbnail_mismatch" for f in rt["findings"]), rt

    # C2PA: una JPEG normale non ha manifest → assente (campo c2pa nullo).
    cb = io.BytesIO(); Image.new("RGB", (32, 32), (120, 120, 120)).save(cb, "JPEG")
    assert verify_image(cb.getvalue()).get("c2pa") is None, "JPEG senza C2PA deve avere c2pa nullo"

    # Tabelle di quantizzazione non standard (qtable custom uniforme) → info nonstandard_quant.
    qb = io.BytesIO()
    Image.new("RGB", (64, 64), (180, 120, 90)).save(qb, "JPEG", qtables=[[20] * 64, [20] * 64])
    rq = verify_image(qb.getvalue())
    assert any(f["code"] == "nonstandard_quant" for f in rq["findings"]), rq

    # Copy-move: clono una regione (texture casuale) → rilevato con copymove attivo.
    base = _np.random.default_rng(42).integers(0, 255, (400, 400), dtype=_np.uint8)
    base[40:180, 40:180] = base[210:350, 210:350]  # patch 140x140 duplicata
    cb2 = io.BytesIO(); Image.fromarray(base).convert("RGB").save(cb2, "JPEG", quality=95)
    rcm = verify_image(cb2.getvalue(), copy_move=True)
    assert rcm.get("copyMove", {}).get("detected") is True, rcm

    print("OK: UNSIGNED / VALID_SIGNATURE (signer:", r["signatures"][0]["signer"],
          ") / INVALID_SIGNATURE / CAdES VALID (signer:", rc["signatures"][0]["signer"],
          ") / TRUSTED-CHAIN / QTSP not_configured / IMG EXIF-editor / THUMBNAIL-mismatch / C2PA-absent / NONSTD-QUANT / COPY-MOVE")


if __name__ == "__main__":
    main()
