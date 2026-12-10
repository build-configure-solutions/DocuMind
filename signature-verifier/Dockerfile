# DocuMind Signature Verifier (Fase 2) — microservizio pyHanko/FastAPI
FROM python:3.12-slim

WORKDIR /app

# Runtime per OpenCV headless (copy-move)
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*

# Dipendenze Python (cryptography/asn1crypto via wheel; openssl già presente nello slim)
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app.py .
COPY qualified.py .
COPY imaging.py .
COPY fetch_trustlist.py .
# Strumenti di supporto: certificato di TEST per la firma e smoke-test del servizio
COPY gen_test_cert.py selftest.py ./

EXPOSE 8000

# Healthcheck semplice sul /health
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/health').status==200 else 1)"

CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
