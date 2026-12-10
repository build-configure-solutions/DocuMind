"""Genera un certificato self-signed in PKCS#12 per lo SVILUPPO della firma PAdES.

NON usare in produzione: una firma con questo certificato è "tecnica" (catena non fidata).
Per la produzione fornire un .p12 emesso da una CA dell'ente (o un QTSP per il qualificato).

Uso:  python gen_test_cert.py [out.p12] [password]
"""
import sys, datetime
from cryptography import x509
from cryptography.x509.oid import NameOID
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.serialization import pkcs12, BestAvailableEncryption

out = sys.argv[1] if len(sys.argv) > 1 else "firma-test.p12"
pwd = (sys.argv[2] if len(sys.argv) > 2 else "test").encode()

key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
name = x509.Name([
    x509.NameAttribute(NameOID.COMMON_NAME, u"DocuMind Test Signer"),
    x509.NameAttribute(NameOID.ORGANIZATION_NAME, u"DocuMind"),
])
now = datetime.datetime.now(datetime.timezone.utc)
cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name)
        .public_key(key.public_key()).serial_number(x509.random_serial_number())
        .not_valid_before(now - datetime.timedelta(days=1))
        .not_valid_after(now + datetime.timedelta(days=3650))
        .sign(key, hashes.SHA256()))
data = pkcs12.serialize_key_and_certificates(b"documind", key, cert, None, BestAvailableEncryption(pwd))
with open(out, "wb") as f:
    f.write(data)
print(f"Scritto {out} (password: {pwd.decode()}). Imposta SIGNING_CERT_PATH={out} e SIGNING_CERT_PASSWORD sul container signature-verifier.")
