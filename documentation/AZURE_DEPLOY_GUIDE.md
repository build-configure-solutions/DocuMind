# DocuMind AI — Guida Deployment su Azure

> Guida step-by-step · Architettura: Azure Container Apps + PostgreSQL Flexible Server + Redis Cache
> Tempo stimato: 2-3 ore per il primo deployment completo

---

## Indice

1. [Architettura target su Azure](#1-architettura-target-su-azure)
2. [Prerequisiti](#2-prerequisiti)
3. [Step 1 — Resource Group e variabili](#step-1--resource-group-e-variabili)
4. [Step 2 — Azure Container Registry](#step-2--azure-container-registry)
5. [Step 3 — Azure Database for PostgreSQL](#step-3--azure-database-for-postgresql)
6. [Step 4 — Azure Cache for Redis](#step-4--azure-cache-for-redis)
7. [Step 5 — Azure Blob Storage](#step-5--azure-blob-storage)
8. [Step 6 — Azure Key Vault](#step-6--azure-key-vault)
9. [Step 7 — Virtual Network e Networking privato](#step-7--virtual-network-e-networking-privato)
10. [Step 8 — Build e Push immagini Docker](#step-8--build-e-push-immagini-docker)
11. [Step 9 — Preparazione database](#step-9--preparazione-database)
12. [Step 10 — Azure Container Apps Environment](#step-10--azure-container-apps-environment)
13. [Step 11 — Deploy Backend](#step-11--deploy-backend)
14. [Step 12 — Deploy Frontend](#step-12--deploy-frontend)
15. [Step 13 — Custom domain e HTTPS](#step-13--custom-domain-e-https)
16. [Step 14 — Seed iniziale e verifica](#step-14--seed-iniziale-e-verifica)
17. [Step 15 — CI/CD con GitHub Actions](#step-15--cicd-con-github-actions)
18. [Costi stimati](#costi-stimati)
19. [Troubleshooting](#troubleshooting)

---

## 1. Architettura target su Azure

```
                         ┌──────────────────────────────────┐
                         │        Internet / Browser         │
                         └────────────┬─────────────────────┘
                                      │ HTTPS
                    ┌─────────────────▼─────────────────────┐
                    │         Azure Front Door (CDN)          │
                    │   SSL termination + WAF (opzionale)    │
                    └──────────┬─────────────────┬──────────┘
                               │                 │
                 ┌─────────────▼───┐     ┌───────▼──────────────┐
                 │  Static Web App │     │  Container Apps Env   │
                 │   (Frontend)    │     │                       │
                 │  React + Nginx  │     │  ┌─────────────────┐  │
                 └─────────────────┘     │  │  Backend        │  │
                                         │  │  Node.js :3001  │  │
                                         │  │  (2 repliche)   │  │
                                         │  └────────┬────────┘  │
                                         └───────────┼───────────┘
                                                     │ VNet privato
                    ┌────────────────────────────────┼────────────┐
                    │            Subnet privata       │            │
                    │  ┌──────────────┐  ┌───────────▼──────────┐ │
                    │  │ Azure Redis  │  │ PostgreSQL Flexible   │ │
                    │  │ Cache        │  │ Server + pgvector     │ │
                    │  └──────────────┘  └──────────────────────┘ │
                    └────────────────────────────────────────────┘
                    
                    ┌─────────────────┐    ┌──────────────────┐
                    │  Blob Storage   │    │   Key Vault       │
                    │  (file upload)  │    │  (secrets/keys)   │
                    └─────────────────┘    └──────────────────┘
                    
                    ┌─────────────────────────────────────────────┐
                    │   Azure Container Registry (ACR)            │
                    │   Immagini: documind-backend, documind-frontend│
                    └─────────────────────────────────────────────┘
```

### Servizi Azure utilizzati

| Servizio | Tier consigliato | Scopo |
|---|---|---|
| Azure Container Apps | Consumption | Backend Node.js + worker |
| Azure Static Web Apps | Standard | Frontend React |
| Azure Database for PostgreSQL Flexible Server | B4ms (prod: D4ds) | DB principale + pgVector |
| Azure Cache for Redis | C1 Standard | BullMQ queue + caching |
| Azure Blob Storage | LRS Standard | File documenti |
| Azure Container Registry | Basic | Immagini Docker |
| Azure Key Vault | Standard | Segreti e chiavi |
| Azure Virtual Network | — | Isolamento rete privata |
| Azure Front Door | Standard | CDN + SSL + WAF opzionale |

---

## 2. Prerequisiti

### Software locale richiesto

```bash
# Verifica versioni minime
az --version          # Azure CLI >= 2.60
docker --version      # Docker >= 24
node --version        # Node.js >= 20
git --version         # Git >= 2.40
```

### Installazione Azure CLI (se mancante)

```bash
# Windows (PowerShell)
winget install -e --id Microsoft.AzureCLI

# macOS
brew install azure-cli

# Linux (Ubuntu/Debian)
curl -sL https://aka.ms/InstallAzureCLIDeb | sudo bash
```

### Login Azure

```bash
az login
# Seleziona la subscription corretta
az account list --output table
az account set --subscription "NOME-O-ID-SUBSCRIPTION"
```

### Estensioni Azure CLI necessarie

```bash
az extension add --name containerapp --upgrade
az extension add --name rdbms-connect --upgrade
az provider register --namespace Microsoft.App
az provider register --namespace Microsoft.OperationalInsights
```

---

## Step 1 — Resource Group e variabili

Definisci tutte le variabili in un unico blocco — le userai in tutti i passi successivi.

```bash
# ── PERSONALIZZA QUESTI VALORI ──────────────────────────────────────────
export LOCATION="italynorth"               # Regione Azure (italynorth, westeurope, northeurope)
export PROJECT="documind"                  # Prefisso risorse (solo lettere minuscole e numeri)
export ENVIRONMENT="prod"                  # prod | staging | dev
# ────────────────────────────────────────────────────────────────────────

# Nomi risorse (derivati automaticamente)
export RG="${PROJECT}-${ENVIRONMENT}-rg"
export ACR_NAME="${PROJECT}${ENVIRONMENT}acr"          # es. documindprodacr
export PG_SERVER="${PROJECT}-${ENVIRONMENT}-pg"        # es. documind-prod-pg
export REDIS_NAME="${PROJECT}-${ENVIRONMENT}-redis"    # es. documind-prod-redis
export STORAGE_ACCOUNT="${PROJECT}${ENVIRONMENT}stor"  # es. documindprodstor
export KV_NAME="${PROJECT}-${ENVIRONMENT}-kv"          # es. documind-prod-kv
export VNET_NAME="${PROJECT}-${ENVIRONMENT}-vnet"
export SUBNET_DB="${PROJECT}-${ENVIRONMENT}-subnet-db"
export SUBNET_ACA="${PROJECT}-${ENVIRONMENT}-subnet-aca"
export ACA_ENV="${PROJECT}-${ENVIRONMENT}-aca-env"
export BACKEND_APP="${PROJECT}-backend"
export FRONTEND_APP="${PROJECT}-frontend"
export PG_ADMIN_USER="documindadmin"

# Database
export PG_DB_NAME="documind"
export BLOB_CONTAINER="documind-uploads"

# Genera password sicure (salva in luogo sicuro!)
export PG_ADMIN_PASSWORD=$(openssl rand -base64 32 | tr -dc 'A-Za-z0-9!@#$%' | head -c 24)
export JWT_SECRET=$(openssl rand -hex 32)

echo "=== VARIABILI CONFIGURATE ==="
echo "Resource Group  : $RG"
echo "Location        : $LOCATION"
echo "ACR             : $ACR_NAME"
echo "PostgreSQL      : $PG_SERVER"
echo "Redis           : $REDIS_NAME"
echo "Storage         : $STORAGE_ACCOUNT"
echo "Key Vault       : $KV_NAME"
echo ""
echo "=== SALVA QUESTE CREDENZIALI IN LUOGO SICURO ==="
echo "PG_ADMIN_PASSWORD: $PG_ADMIN_PASSWORD"
echo "JWT_SECRET       : $JWT_SECRET"
```

### Crea il Resource Group

```bash
az group create \
  --name "$RG" \
  --location "$LOCATION" \
  --tags project=documind environment=$ENVIRONMENT
```

---

## Step 2 — Azure Container Registry

Il registry privato per le immagini Docker del backend e del frontend.

```bash
# Crea il Container Registry
az acr create \
  --resource-group "$RG" \
  --name "$ACR_NAME" \
  --sku Basic \
  --admin-enabled true \
  --location "$LOCATION"

# Recupera le credenziali del registry
export ACR_LOGIN_SERVER=$(az acr show \
  --name "$ACR_NAME" \
  --query loginServer \
  --output tsv)

export ACR_USERNAME=$(az acr credential show \
  --name "$ACR_NAME" \
  --query username \
  --output tsv)

export ACR_PASSWORD=$(az acr credential show \
  --name "$ACR_NAME" \
  --query "passwords[0].value" \
  --output tsv)

echo "ACR Login Server : $ACR_LOGIN_SERVER"
echo "ACR Username     : $ACR_USERNAME"
```

---

## Step 3 — Azure Database for PostgreSQL

PostgreSQL Flexible Server con estensione **pgvector** abilitata.

```bash
# Crea il server PostgreSQL Flexible
az postgres flexible-server create \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --location "$LOCATION" \
  --admin-user "$PG_ADMIN_USER" \
  --admin-password "$PG_ADMIN_PASSWORD" \
  --sku-name "Standard_B1ms" \
  --tier "Burstable" \
  --storage-size 32 \
  --version 16 \
  --high-availability Disabled \
  --backup-retention 7 \
  --geo-redundant-backup Disabled \
  --public-access None \
  --yes

# ⏳ Attendi ~5 minuti per la creazione del server

# Crea il database principale
az postgres flexible-server db create \
  --resource-group "$RG" \
  --server-name "$PG_SERVER" \
  --database-name "$PG_DB_NAME"

# Abilita l'estensione pgvector (necessaria per RAG/embedding)
az postgres flexible-server parameter set \
  --resource-group "$RG" \
  --server-name "$PG_SERVER" \
  --name azure.extensions \
  --value "vector,uuid-ossp,pg_trgm"

# Recupera il FQDN del server
export PG_HOST=$(az postgres flexible-server show \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --query fullyQualifiedDomainName \
  --output tsv)

echo "PostgreSQL Host: $PG_HOST"

# Connection string completa (sistema)
export DATABASE_URL="postgresql://${PG_ADMIN_USER}:${PG_ADMIN_PASSWORD}@${PG_HOST}:5432/${PG_DB_NAME}?schema=public&sslmode=require"
echo "DATABASE_URL: $DATABASE_URL"
```

> **Nota SKU:** Per produzione usa `Standard_D4ds_v5` (tier `GeneralPurpose`).
> Per staging/sviluppo `Standard_B2ms` (tier `Burstable`) è sufficiente.

---

## Step 4 — Azure Cache for Redis

Redis per BullMQ (coda job) e caching delle risposte API.

```bash
# Crea Azure Cache for Redis (C1 Standard = 1GB, con replica)
az redis create \
  --resource-group "$RG" \
  --name "$REDIS_NAME" \
  --location "$LOCATION" \
  --sku Standard \
  --vm-size c1 \
  --minimum-tls-version "1.2"

# ⏳ Attendi ~15 minuti per la creazione

# Recupera la connection string Redis (usa SSL sulla porta 6380)
export REDIS_HOST=$(az redis show \
  --resource-group "$RG" \
  --name "$REDIS_NAME" \
  --query hostName \
  --output tsv)

export REDIS_KEY=$(az redis list-keys \
  --resource-group "$RG" \
  --name "$REDIS_NAME" \
  --query primaryKey \
  --output tsv)

export REDIS_URL="rediss://:${REDIS_KEY}@${REDIS_HOST}:6380/0"
echo "Redis Host: $REDIS_HOST"
```

> **Nota:** Il prefisso `rediss://` (con doppia 's') indica SSL — obbligatorio su Azure.
> Il backend usa `ioredis` che supporta `rediss://` nativamente.

---

## Step 5 — Azure Blob Storage

Storage per i file caricati dagli utenti (documenti PDF e immagini).

```bash
# Crea lo Storage Account
az storage account create \
  --resource-group "$RG" \
  --name "$STORAGE_ACCOUNT" \
  --location "$LOCATION" \
  --sku Standard_LRS \
  --kind StorageV2 \
  --access-tier Hot \
  --min-tls-version TLS1_2 \
  --allow-blob-public-access false \
  --https-only true

# Crea il container per i documenti
az storage container create \
  --name "$BLOB_CONTAINER" \
  --account-name "$STORAGE_ACCOUNT" \
  --public-access off \
  --auth-mode login

# Recupera la connection string
export AZURE_STORAGE_CONNECTION_STRING=$(az storage account show-connection-string \
  --resource-group "$RG" \
  --name "$STORAGE_ACCOUNT" \
  --output tsv)

echo "Storage Account: $STORAGE_ACCOUNT"
echo "Container: $BLOB_CONTAINER"
```

---

## Step 6 — Azure Key Vault

Centralizza tutti i segreti — API key, JWT secret, password database.

```bash
# Crea Key Vault
az keyvault create \
  --resource-group "$RG" \
  --name "$KV_NAME" \
  --location "$LOCATION" \
  --sku standard \
  --enable-rbac-authorization true \
  --retention-days 90

# Assegna il ruolo Key Vault Secrets Officer al tuo account
MY_OBJECT_ID=$(az ad signed-in-user show --query id --output tsv)
KV_ID=$(az keyvault show --name "$KV_NAME" --query id --output tsv)

az role assignment create \
  --role "Key Vault Secrets Officer" \
  --assignee "$MY_OBJECT_ID" \
  --scope "$KV_ID"

# Carica tutti i segreti nel Key Vault
az keyvault secret set --vault-name "$KV_NAME" --name "JWT-SECRET"         --value "$JWT_SECRET"
az keyvault secret set --vault-name "$KV_NAME" --name "DATABASE-URL"        --value "$DATABASE_URL"
az keyvault secret set --vault-name "$KV_NAME" --name "REDIS-URL"           --value "$REDIS_URL"
az keyvault secret set --vault-name "$KV_NAME" --name "PG-ADMIN-PASSWORD"   --value "$PG_ADMIN_PASSWORD"
az keyvault secret set --vault-name "$KV_NAME" --name "ACR-PASSWORD"        --value "$ACR_PASSWORD"
az keyvault secret set --vault-name "$KV_NAME" --name "STORAGE-CONN-STRING" --value "$AZURE_STORAGE_CONNECTION_STRING"

# Aggiungi le chiavi AI (compila con i valori reali)
az keyvault secret set --vault-name "$KV_NAME" --name "ANTHROPIC-API-KEY"   --value "sk-ant-INSERISCI-QUI"
az keyvault secret set --vault-name "$KV_NAME" --name "OPENAI-API-KEY"      --value "sk-INSERISCI-QUI"
az keyvault secret set --vault-name "$KV_NAME" --name "AZURE-DI-KEY"        --value "INSERISCI-QUI"
az keyvault secret set --vault-name "$KV_NAME" --name "AZURE-DI-ENDPOINT"   --value "https://INSERISCI-QUI.cognitiveservices.azure.com"

echo "✅ Key Vault popolato: $KV_NAME"
```

---

## Step 7 — Virtual Network e Networking privato

Isola il database e Redis dalla rete pubblica.

```bash
# Crea la VNet principale
az network vnet create \
  --resource-group "$RG" \
  --name "$VNET_NAME" \
  --location "$LOCATION" \
  --address-prefixes "10.0.0.0/16"

# Subnet per Container Apps (delegata)
az network vnet subnet create \
  --resource-group "$RG" \
  --vnet-name "$VNET_NAME" \
  --name "$SUBNET_ACA" \
  --address-prefixes "10.0.0.0/23" \
  --delegations "Microsoft.App/environments"

# Subnet per i servizi dati (PostgreSQL e Redis)
az network vnet subnet create \
  --resource-group "$RG" \
  --vnet-name "$VNET_NAME" \
  --name "$SUBNET_DB" \
  --address-prefixes "10.0.4.0/24"

# Recupera gli ID delle subnet
export SUBNET_ACA_ID=$(az network vnet subnet show \
  --resource-group "$RG" \
  --vnet-name "$VNET_NAME" \
  --name "$SUBNET_ACA" \
  --query id --output tsv)

export SUBNET_DB_ID=$(az network vnet subnet show \
  --resource-group "$RG" \
  --vnet-name "$VNET_NAME" \
  --name "$SUBNET_DB" \
  --query id --output tsv)

# Collega PostgreSQL alla VNet (Private Endpoint)
az postgres flexible-server vnet-rule create \
  --resource-group "$RG" \
  --server-name "$PG_SERVER" \
  --name "aca-vnet-rule" \
  --subnet "$SUBNET_DB_ID"

# Regola firewall: abilita accesso temporaneo dal tuo IP per le migrazioni
MY_IP=$(curl -s https://ifconfig.me)
az postgres flexible-server firewall-rule create \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --rule-name "my-ip-temp" \
  --start-ip-address "$MY_IP" \
  --end-ip-address "$MY_IP"

echo "✅ VNet e networking configurati"
echo "Il tuo IP ($MY_IP) ha accesso temporaneo a PostgreSQL per le migrazioni"
```

---

## Step 8 — Build e Push immagini Docker

### 8.1 Modifica il Dockerfile del backend per produzione

Il `CMD` attuale esegue `db:seed` ad ogni avvio — da cambiare in produzione.
Crea un Dockerfile di produzione separato:

```bash
cat > backend/Dockerfile.prod << 'EOF'
FROM node:20-alpine AS base
WORKDIR /app

# Dipendenze sistema per Tesseract OCR e Sharp
RUN apk add --no-cache \
    python3 make g++ \
    tesseract-ocr \
    tesseract-ocr-data-ita \
    tesseract-ocr-data-eng \
    openssl

# Dipendenze npm (solo produzione)
COPY package*.json ./
RUN npm install --omit=dev --ignore-scripts && npm rebuild

# Genera client Prisma per entrambi gli schemi
COPY prisma ./prisma
RUN npx prisma generate --schema=prisma/schema_system.prisma
RUN npx prisma generate --schema=prisma/schema_tenant.prisma

# Copia sorgenti
COPY src ./src
COPY scripts ./scripts

# Cartella uploads locale (fallback se Blob Storage non configurato)
RUN mkdir -p /app/uploads /app/watch

EXPOSE 3001

# In produzione: solo db push schema di sistema (idempotente) + avvio
# Il seed va eseguito MANUALMENTE una volta sola (Step 14)
CMD ["sh", "-c", "npx prisma db push --schema=prisma/schema_system.prisma --accept-data-loss && node src/index.js"]
EOF

echo "✅ Dockerfile.prod creato"
```

### 8.2 Build e push delle immagini

```bash
# Login al registry
docker login "$ACR_LOGIN_SERVER" \
  --username "$ACR_USERNAME" \
  --password "$ACR_PASSWORD"

# === BUILD BACKEND ===
cd backend
docker build \
  -f Dockerfile.prod \
  -t "${ACR_LOGIN_SERVER}/documind-backend:latest" \
  -t "${ACR_LOGIN_SERVER}/documind-backend:$(git rev-parse --short HEAD)" \
  .

docker push "${ACR_LOGIN_SERVER}/documind-backend:latest"
docker push "${ACR_LOGIN_SERVER}/documind-backend:$(git rev-parse --short HEAD)"

cd ..

# === BUILD FRONTEND ===
# IMPORTANTE: VITE_API_BASE_URL sarà l'URL del backend Container App
# Prima ottieni l'URL (lo configureremo dopo Step 11)
# Per ora usa un placeholder — lo aggiorneremo dopo il deploy del backend

cd frontend
docker build \
  --build-arg VITE_API_BASE_URL="https://${BACKEND_APP}.PLACEHOLDER.azurecontainerapps.io" \
  -t "${ACR_LOGIN_SERVER}/documind-frontend:latest" \
  -t "${ACR_LOGIN_SERVER}/documind-frontend:$(git rev-parse --short HEAD)" \
  .

docker push "${ACR_LOGIN_SERVER}/documind-frontend:latest"
docker push "${ACR_LOGIN_SERVER}/documind-frontend:$(git rev-parse --short HEAD)"

cd ..

echo "✅ Immagini pushate su $ACR_LOGIN_SERVER"
az acr repository list --name "$ACR_NAME" --output table
```

> **Alternativa più veloce:** usa Azure ACR Tasks per buildare direttamente nel cloud:
> ```bash
> az acr build --registry "$ACR_NAME" --image documind-backend:latest ./backend -f backend/Dockerfile.prod
> az acr build --registry "$ACR_NAME" --image documind-frontend:latest ./frontend
> ```

---

## Step 9 — Preparazione database

### 9.1 Abilita pgvector e crea lo schema iniziale

```bash
# Installa psql se non presente
# Windows: scarica da https://www.postgresql.org/download/windows/
# macOS:   brew install postgresql
# Linux:   sudo apt install postgresql-client

#Public Network access

$ MSYS_NO_PATHCONV=1 az postgres flexible-server update \
  --name "$PG_SERVER" \
  --resource-group "$RG" \
  --public-access Enabled

# Enable your IP to connect (adding Firewall rule)
MY_IP=$(curl -s ifconfig.me)

MSYS_NO_PATHCONV=1 az postgres flexible-server firewall-rule create \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --rule-name "allow-local" \
  --start-ip-address "$MY_IP" \
  --end-ip-address "$MY_IP"


# Connessione al database (il tuo IP è già autorizzato dallo Step 7)
PGPASSWORD="$PG_ADMIN_PASSWORD" psql \
  -h "$PG_HOST" \
  -U "$PG_ADMIN_USER" \
  -d "$PG_DB_NAME" \
  -c "CREATE EXTENSION IF NOT EXISTS vector; CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\"; CREATE EXTENSION IF NOT EXISTS pg_trgm;"

echo "✅ Estensioni PostgreSQL abilitate"
```

### 9.2 Esegui le migrazioni Prisma (schema sistema)

```bash
cd backend

# Esporta le variabili necessarie per Prisma
export DATABASE_URL="postgresql://${PG_ADMIN_USER}:${PG_ADMIN_PASSWORD}@${PG_HOST}:5432/${PG_DB_NAME}?schema=public&sslmode=require"

# Push dello schema di sistema (crea tabelle Tenant, SuperAdmin, SystemSettings)
npx prisma db push \
  --schema=prisma/schema_system.prisma \
  --accept-data-loss

echo "✅ Schema sistema creato"

# Verifica le tabelle create
PGPASSWORD="$PG_ADMIN_PASSWORD" psql \
  -h "$PG_HOST" \
  -U "$PG_ADMIN_USER" \
  -d "$PG_DB_NAME" \
  -c "\dt public.*"

cd ..
```

> **Nota:** Lo schema tenant (`schema_tenant.prisma`) viene creato dinamicamente
> dal `tenantManager.js` per ogni nuovo tenant — non serve eseguirlo manualmente.

### 9.3 Rimuovi la regola firewall temporanea (dopo le migrazioni)

```bash
# Rimuovi l'accesso IP temporaneo — il DB sarà accessibile solo via VNet
az postgres flexible-server firewall-rule delete \
  --resource-group "$RG" \
  --name "$PG_SERVER" \
  --rule-name "my-ip-temp" \
  --yes

echo "✅ Accesso IP pubblico rimosso — DB accessibile solo via VNet privata"
```

---

## Step 10 — Azure Container Apps Environment

L'Environment è il namespace condiviso per tutti i Container App (backend + frontend).

```bash
# Crea il Log Analytics Workspace (richiesto da Container Apps)
export LAW_NAME="${PROJECT}-${ENVIRONMENT}-law"

az monitor log-analytics workspace create \
  --resource-group "$RG" \
  --workspace-name "$LAW_NAME" \
  --location "$LOCATION" \
  --sku PerGB2018

export LAW_ID=$(az monitor log-analytics workspace show \
  --resource-group "$RG" \
  --workspace-name "$LAW_NAME" \
  --query customerId --output tsv)

export LAW_KEY=$(az monitor log-analytics workspace get-shared-keys \
  --resource-group "$RG" \
  --workspace-name "$LAW_NAME" \
  --query primarySharedKey --output tsv)

export MSYS_NO_PATHCONV=1

SUBNET_ACA_ID=$(az network vnet subnet show \
  --resource-group "$RG" \
  --vnet-name "$VNET_NAME" \
  --name "documind-prod-subnet-aca" \
  --query id -o tsv)

echo "Subnet ID: $SUBNET_ACA_ID"  # verifica che inizi con /subscriptions/
Subnet ID: /subscriptions/e8556421-f257-4271-a67d-f74901f3de42/resourceGroups/documind-prod-rg/providers/Microsoft.Network/virtualNetworks/documind-prod-vnet/subnets/documind-prod-subnet-aca


# Crea il Container Apps Environment nella VNet
az containerapp env create \
  --resource-group "$RG" \
  --name "$ACA_ENV" \
  --location "$LOCATION" \
  --logs-workspace-id "$LAW_ID" \
  --logs-workspace-key "$LAW_KEY" \
  --infrastructure-subnet-resource-id "$SUBNET_ACA_ID" \
  --internal-only false

echo "✅ Container Apps Environment creato: $ACA_ENV"
```

---

## Step 11 — Deploy Backend

### 11.1 Crea un Managed Identity per il backend

Il Managed Identity permette al Container App di leggere i segreti da Key Vault
senza credenziali hardcoded.

```bash
# Crea User-Assigned Managed Identity
export IDENTITY_NAME="${PROJECT}-${ENVIRONMENT}-identity"

az identity create \
  --resource-group "$RG" \
  --name "$IDENTITY_NAME" \
  --location "$LOCATION"

export IDENTITY_ID=$(az identity show \
  --resource-group "$RG" \
  --name "$IDENTITY_NAME" \
  --query id --output tsv)

export IDENTITY_PRINCIPAL=$(az identity show \
  --resource-group "$RG" \
  --name "$IDENTITY_NAME" \
  --query principalId --output tsv)

# Assegna il ruolo Key Vault Secrets User all'identity
az role assignment create \
  --role "Key Vault Secrets User" \
  --assignee "$IDENTITY_PRINCIPAL" \
  --scope "$KV_ID"

# Assegna il ruolo AcrPull per leggere le immagini dal registry
ACR_ID=$(az acr show --name "$ACR_NAME" --query id --output tsv)
az role assignment create \
  --role "AcrPull" \
  --assignee "$IDENTITY_PRINCIPAL" \
  --scope "$ACR_ID"

echo "✅ Managed Identity configurata: $IDENTITY_NAME"
```

### 11.2 Recupera i riferimenti ai segreti Key Vault

```bash
# URL base Key Vault
KV_URI="https://${KV_NAME}.vault.azure.net/secrets"

# Funzione helper per creare il riferimento Key Vault
kv_ref() { echo "keyvaultref:${KV_URI}/${1}"; }
```

### 11.3 Deploy del Container App backend

```bash
az containerapp create \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --environment "$ACA_ENV" \
  --image "${ACR_LOGIN_SERVER}/documind-backend:latest" \
  --registry-server "$ACR_LOGIN_SERVER" \
  --registry-identity "$IDENTITY_ID" \
  --user-assigned "$IDENTITY_ID" \
  --target-port 3001 \
  --ingress external \
  --transport http \
  --min-replicas 1 \
  --max-replicas 3 \
  --cpu 1.0 \
  --memory 2.0Gi \
  --env-vars \
    "NODE_ENV=production" \
    "PORT=3001" \
    "JWT_EXPIRY=8h" \
    "DEFAULT_LLM_PROVIDER=claude" \
    "DEFAULT_LLM_MODEL=claude-sonnet-4-20250514" \
    "AZURE_DI_MODEL=prebuilt-layout" \
    "AZURE_STORAGE_CONTAINER_NAME=${BLOB_CONTAINER}" \
    "DATABASE_URL=secretref:database-url" \
    "REDIS_URL=secretref:redis-url" \
    "JWT_SECRET=secretref:jwt-secret" \
    "ANTHROPIC_API_KEY=secretref:anthropic-api-key" \
    "OPENAI_API_KEY=secretref:openai-api-key" \
    "AZURE_DI_ENDPOINT=secretref:azure-di-endpoint" \
    "AZURE_DI_KEY=secretref:azure-di-key" \
    "AZURE_STORAGE_CONNECTION_STRING=secretref:storage-conn-string" \
  --secrets \
    "database-url=$(kv_ref DATABASE-URL)" \
    "redis-url=$(kv_ref REDIS-URL)" \
    "jwt-secret=$(kv_ref JWT-SECRET)" \
    "anthropic-api-key=$(kv_ref ANTHROPIC-API-KEY)" \
    "openai-api-key=$(kv_ref OPENAI-API-KEY)" \
    "azure-di-endpoint=$(kv_ref AZURE-DI-ENDPOINT)" \
    "azure-di-key=$(kv_ref AZURE-DI-KEY)" \
    "storage-conn-string=$(kv_ref STORAGE-CONN-STRING)"

# Recupera l'URL del backend
export BACKEND_URL=$(az containerapp show \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --query "properties.configuration.ingress.fqdn" \
  --output tsv)

echo "✅ Backend deployato"
echo "Backend URL: https://${BACKEND_URL}"

# Aggiorna FRONTEND_URL nel backend (necessario per CORS)
az containerapp update \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --set-env-vars "FRONTEND_URL=https://${FRONTEND_APP}.PLACEHOLDER.azurecontainerapps.io"
```

### 11.4 Verifica health check backend

```bash
# Attendi 60 secondi per l'avvio
sleep 60

curl -sf "https://${BACKEND_URL}/api/health" && echo "✅ Backend healthy" || echo "❌ Backend non risponde"
curl -sf "https://${BACKEND_URL}/api/health/ready" | python3 -m json.tool
```

---

## Step 12 — Deploy Frontend

### 12.1 Rebuild frontend con URL backend reale

Ora che conosci l'URL del backend, ribuildi il frontend con il valore corretto.

```bash
cd frontend

# Rebuild con l'URL reale del backend
docker build \
  --build-arg VITE_API_BASE_URL="https://${BACKEND_URL}" \
  -t "${ACR_LOGIN_SERVER}/documind-frontend:latest" \
  -t "${ACR_LOGIN_SERVER}/documind-frontend:$(git rev-parse --short HEAD)" \
  .

docker push "${ACR_LOGIN_SERVER}/documind-frontend:latest"
cd ..
```

### 12.2 Verifica nginx.conf per proxy WebSocket

Il frontend deve fare proxy delle chiamate `/api` e `/socket.io` al backend.
Verifica o crea `frontend/nginx.conf`:

```bash
cat > frontend/nginx.conf << 'EOF'
server {
    listen 80;
    server_name _;
    root /usr/share/nginx/html;
    index index.html;

    # Gzip compression
    gzip on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml;

    # React SPA: fallback su index.html per le route client-side
    location / {
        try_files $uri $uri/ /index.html;
    }

    # Cache per assets statici
    location ~* \.(js|css|png|jpg|jpeg|gif|ico|svg|woff|woff2)$ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # Security headers
    add_header X-Frame-Options "SAMEORIGIN" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
}
EOF
```

### 12.3 Deploy del Container App frontend

```bash
az containerapp create \
  --resource-group "$RG" \
  --name "$FRONTEND_APP" \
  --environment "$ACA_ENV" \
  --image "${ACR_LOGIN_SERVER}/documind-frontend:latest" \
  --registry-server "$ACR_LOGIN_SERVER" \
  --registry-identity "$IDENTITY_ID" \
  --user-assigned "$IDENTITY_ID" \
  --target-port 80 \
  --ingress external \
  --transport http \
  --min-replicas 1 \
  --max-replicas 2 \
  --cpu 0.5 \
  --memory 1.0Gi

# Recupera URL frontend
export FRONTEND_URL=$(az containerapp show \
  --resource-group "$RG" \
  --name "$FRONTEND_APP" \
  --query "properties.configuration.ingress.fqdn" \
  --output tsv)

echo "✅ Frontend deployato"
echo "Frontend URL: https://${FRONTEND_URL}"

# Aggiorna FRONTEND_URL nel backend con l'URL reale
az containerapp update \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --set-env-vars "FRONTEND_URL=https://${FRONTEND_URL}"

echo "✅ CORS backend aggiornato con URL frontend reale"
```

---

## Step 13 — Custom domain e HTTPS

### 13.1 Configura custom domain sul backend

```bash
# Sostituisci con il tuo dominio reale
export CUSTOM_DOMAIN_API="api.documind.tuodominio.it"
export CUSTOM_DOMAIN_APP="app.documind.tuodominio.it"

# Ottieni il verification ID per il dominio
az containerapp hostname add \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --hostname "$CUSTOM_DOMAIN_API"

# Il comando mostra un TXT record da aggiungere al DNS del tuo dominio
# Esempio output:
#   Add a TXT record: asuid.api.documind.tuodominio.it → <verification-id>
#   Add a CNAME record: api.documind.tuodominio.it → <backend-url>.azurecontainerapps.io
```

### 13.2 Aggiungi i record DNS

Nel pannello del tuo DNS provider, aggiungi:

```
# Record per il backend API
TXT  asuid.api.documind.tuodominio.it  →  <verification-id-dal-comando-precedente>
CNAME  api.documind.tuodominio.it  →  <BACKEND_URL>

# Record per il frontend
TXT  asuid.app.documind.tuodominio.it  →  <verification-id-frontend>
CNAME  app.documind.tuodominio.it  →  <FRONTEND_URL>
```

### 13.3 Associa il certificato TLS (managed automaticamente)

```bash
# Aspetta la propagazione DNS (10-30 minuti)

# Backend
az containerapp hostname bind \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --hostname "$CUSTOM_DOMAIN_API" \
  --environment "$ACA_ENV" \
  --validation-method CNAME

# Frontend
az containerapp hostname bind \
  --resource-group "$RG" \
  --name "$FRONTEND_APP" \
  --hostname "$CUSTOM_DOMAIN_APP" \
  --environment "$ACA_ENV" \
  --validation-method CNAME

echo "✅ Certificati TLS gestiti automaticamente da Azure Container Apps"
echo "Backend  : https://${CUSTOM_DOMAIN_API}"
echo "Frontend : https://${CUSTOM_DOMAIN_APP}"

# Aggiorna CORS con il dominio definitivo
az containerapp update \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --set-env-vars "FRONTEND_URL=https://${CUSTOM_DOMAIN_APP}"
```

---

## Step 14 — Seed iniziale e verifica

### 14.1 Esegui il seed UNA SOLA VOLTA

```bash
# Esegui il seed tramite exec nel container del backend
# Prima recupera il nome del replica attivo
REPLICA=$(az containerapp replica list \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --query "[0].name" --output tsv)

az containerapp exec \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --replica "$REPLICA" \
  --command "node prisma/seed.js"

echo "✅ Seed completato — utenti di default creati"
```

### 14.2 Verifica completa del sistema

```bash
BASE_URL="https://${CUSTOM_DOMAIN_API}"  # oppure https://${BACKEND_URL}

echo "=== TEST HEALTH CHECK ==="
curl -sf "${BASE_URL}/api/health" | python3 -m json.tool

echo ""
echo "=== TEST READINESS ==="
curl -sf "${BASE_URL}/api/health/ready" | python3 -m json.tool

echo ""
echo "=== TEST LOGIN (admin) ==="
curl -s -X POST "${BASE_URL}/api/auth/login" \
  -H "Content-Type: application/json" \
  -H "x-tenant-slug: default" \
  -d '{"username":"cgaro","password":"admin123"}' \
  | python3 -m json.tool

echo ""
echo "✅ Verifica completata"
echo "🌐 Apri il browser su: https://${CUSTOM_DOMAIN_APP}"
```

### 14.3 Cambia le password di default immediatamente

```bash
# Dopo il primo login, vai su Settings → Cambia password
# oppure usa l'API:
TOKEN=$(curl -s -X POST "${BASE_URL}/api/auth/login" \
  -H "Content-Type: application/json" \
  -H "x-tenant-slug: default" \
  -d '{"username":"cgaro","password":"admin123"}' | python3 -c "import sys,json; print(json.load(sys.stdin)['token'])")

curl -s -X POST "${BASE_URL}/api/auth/change-password" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -H "x-tenant-slug: default" \
  -d '{"currentPassword":"admin123","newPassword":"NUOVA-PASSWORD-SICURA"}'
```

---

## Step 15 — CI/CD con GitHub Actions

Crea `.github/workflows/deploy-azure.yml` nella root del repository:

```bash
mkdir -p .github/workflows

cat > .github/workflows/deploy-azure.yml << 'WORKFLOW'
name: Deploy DocuMind AI to Azure

on:
  push:
    branches: [main]
  workflow_dispatch:

env:
  AZURE_RESOURCE_GROUP: ${{ vars.AZURE_RG }}
  ACR_LOGIN_SERVER: ${{ vars.ACR_LOGIN_SERVER }}
  BACKEND_APP: ${{ vars.BACKEND_APP }}
  FRONTEND_APP: ${{ vars.FRONTEND_APP }}
  BACKEND_URL: ${{ vars.BACKEND_URL }}

jobs:
  # ── JOB 1: Test e Build ───────────────────────────────────────────────
  test:
    name: Test Backend
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '20'
          cache: 'npm'
          cache-dependency-path: backend/package-lock.json

      - name: Install dependencies
        working-directory: backend
        run: npm ci

      - name: Run tests
        working-directory: backend
        run: npm test
        env:
          NODE_ENV: test

  # ── JOB 2: Build e Push Backend ──────────────────────────────────────
  build-backend:
    name: Build Backend Image
    runs-on: ubuntu-latest
    needs: test
    outputs:
      image-tag: ${{ steps.meta.outputs.version }}
    steps:
      - uses: actions/checkout@v4

      - name: Login to Azure Container Registry
        uses: azure/docker-login@v2
        with:
          login-server: ${{ env.ACR_LOGIN_SERVER }}
          username: ${{ secrets.ACR_USERNAME }}
          password: ${{ secrets.ACR_PASSWORD }}

      - name: Extract image metadata
        id: meta
        run: echo "version=$(git rev-parse --short HEAD)" >> $GITHUB_OUTPUT

      - name: Build and push backend image
        working-directory: backend
        run: |
          docker build -f Dockerfile.prod \
            -t ${{ env.ACR_LOGIN_SERVER }}/documind-backend:${{ steps.meta.outputs.version }} \
            -t ${{ env.ACR_LOGIN_SERVER }}/documind-backend:latest \
            .
          docker push ${{ env.ACR_LOGIN_SERVER }}/documind-backend:${{ steps.meta.outputs.version }}
          docker push ${{ env.ACR_LOGIN_SERVER }}/documind-backend:latest

  # ── JOB 3: Build e Push Frontend ─────────────────────────────────────
  build-frontend:
    name: Build Frontend Image
    runs-on: ubuntu-latest
    needs: test
    outputs:
      image-tag: ${{ steps.meta.outputs.version }}
    steps:
      - uses: actions/checkout@v4

      - name: Login to Azure Container Registry
        uses: azure/docker-login@v2
        with:
          login-server: ${{ env.ACR_LOGIN_SERVER }}
          username: ${{ secrets.ACR_USERNAME }}
          password: ${{ secrets.ACR_PASSWORD }}

      - name: Extract image metadata
        id: meta
        run: echo "version=$(git rev-parse --short HEAD)" >> $GITHUB_OUTPUT

      - name: Build and push frontend image
        working-directory: frontend
        run: |
          docker build \
            --build-arg VITE_API_BASE_URL=https://${{ env.BACKEND_URL }} \
            -t ${{ env.ACR_LOGIN_SERVER }}/documind-frontend:${{ steps.meta.outputs.version }} \
            -t ${{ env.ACR_LOGIN_SERVER }}/documind-frontend:latest \
            .
          docker push ${{ env.ACR_LOGIN_SERVER }}/documind-frontend:${{ steps.meta.outputs.version }}
          docker push ${{ env.ACR_LOGIN_SERVER }}/documind-frontend:latest

  # ── JOB 4: Deploy su Azure ────────────────────────────────────────────
  deploy:
    name: Deploy to Azure
    runs-on: ubuntu-latest
    needs: [build-backend, build-frontend]
    environment: production
    steps:
      - name: Login to Azure
        uses: azure/login@v2
        with:
          creds: ${{ secrets.AZURE_CREDENTIALS }}

      - name: Update Backend Container App
        run: |
          az containerapp update \
            --resource-group ${{ env.AZURE_RESOURCE_GROUP }} \
            --name ${{ env.BACKEND_APP }} \
            --image ${{ env.ACR_LOGIN_SERVER }}/documind-backend:${{ needs.build-backend.outputs.image-tag }}

      - name: Update Frontend Container App
        run: |
          az containerapp update \
            --resource-group ${{ env.AZURE_RESOURCE_GROUP }} \
            --name ${{ env.FRONTEND_APP }} \
            --image ${{ env.ACR_LOGIN_SERVER }}/documind-frontend:${{ needs.build-frontend.outputs.image-tag }}

      - name: Verify deployment
        run: |
          sleep 30
          curl -sf https://${{ env.BACKEND_URL }}/api/health || exit 1
          echo "✅ Deployment verificato"
WORKFLOW

echo "✅ Workflow GitHub Actions creato"
```

### Configura i GitHub Secrets e Variables

Nel repository GitHub: **Settings → Secrets and variables → Actions**

**Secrets** (valori sensibili):
```
ACR_USERNAME          → valore di $ACR_USERNAME
ACR_PASSWORD          → valore di $ACR_PASSWORD
AZURE_CREDENTIALS     → vedi sotto
```

**Variables** (valori non sensibili):
```
AZURE_RG              → valore di $RG
ACR_LOGIN_SERVER      → valore di $ACR_LOGIN_SERVER
BACKEND_APP           → valore di $BACKEND_APP
FRONTEND_APP          → valore di $FRONTEND_APP
BACKEND_URL           → valore di $BACKEND_URL (il tuo dominio API)
```

**Genera AZURE_CREDENTIALS:**

```bash
# Crea Service Principal per GitHub Actions
az ad sp create-for-rbac \
  --name "${PROJECT}-github-deploy" \
  --role Contributor \
  --scopes "/subscriptions/$(az account show --query id -o tsv)/resourceGroups/${RG}" \
  --sdk-auth

# Il comando restituisce un JSON — incollalo nel secret AZURE_CREDENTIALS
```

---

## Costi stimati

### Configurazione Small (sviluppo/staging)

| Servizio | SKU | Costo/mese stimato |
|---|---|---|
| Container Apps — Backend | 1 vCPU, 2GB, min 1 replica | ~€25 |
| Container Apps — Frontend | 0.5 vCPU, 1GB, min 1 replica | ~€12 |
| PostgreSQL Flexible Server | B2ms, 32GB | ~€45 |
| Azure Cache for Redis | C0 Basic (250MB) | ~€15 |
| Blob Storage | LRS 100GB | ~€3 |
| Container Registry | Basic | ~€5 |
| Key Vault | Standard, 10k operazioni | ~€1 |
| Log Analytics | 1GB/giorno | ~€3 |
| **Totale Small** | | **~€110/mese** |

### Configurazione Production

| Servizio | SKU | Costo/mese stimato |
|---|---|---|
| Container Apps — Backend | 2 vCPU, 4GB, min 2 repliche | ~€120 |
| Container Apps — Frontend | 1 vCPU, 2GB, min 2 repliche | ~€50 |
| PostgreSQL Flexible Server | D4ds_v5, 128GB, HA | ~€320 |
| Azure Cache for Redis | C1 Standard (1GB, replica) | ~€55 |
| Blob Storage | LRS 1TB | ~€20 |
| Container Registry | Standard | ~€20 |
| Key Vault | Standard | ~€5 |
| Log Analytics | 5GB/giorno | ~€75 |
| Front Door Standard | — | ~€35 |
| **Totale Production** | | **~€700/mese** |

> **I costi AI (Claude, Azure DI, OpenAI) sono separati** e dipendono dal volume di documenti processati.
> Usa il Cost-Monitoring Dashboard integrato in DocuMind per monitorarli.

---

## Troubleshooting

### ❌ Backend non si avvia — errore Prisma "schema not found"

```bash
# Controlla i log del container
az containerapp logs show \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --tail 50

# Causa comune: DATABASE_URL mancante o malformata
# Verifica il segreto
az keyvault secret show --vault-name "$KV_NAME" --name "DATABASE-URL" --query value -o tsv
```

### ❌ Errore "could not connect to Redis" — prefix rediss://

```bash
# Azure Redis richiede SSL (rediss://) non redis://
# Verifica la variabile REDIS_URL nel container
az containerapp env var list \
  --resource-group "$RG" \
  --name "$BACKEND_APP"
```

### ❌ pgVector extension not found

```bash
# Riconnettiti al database e crea manualmente l'estensione
# (serve abilitarla anche a livello server come in Step 3)
PGPASSWORD="$PG_ADMIN_PASSWORD" psql \
  -h "$PG_HOST" -U "$PG_ADMIN_USER" -d "$PG_DB_NAME" \
  -c "CREATE EXTENSION IF NOT EXISTS vector;"
```

### ❌ Frontend non riesce a raggiungere il backend (CORS)

```bash
# Verifica che FRONTEND_URL nel backend corrisponda esattamente all'URL del frontend
az containerapp show \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --query "properties.template.containers[0].env[?name=='FRONTEND_URL'].value" \
  --output tsv
```

### ❌ WebSocket/Socket.io non funziona

```bash
# Azure Container Apps supporta WebSocket ma il transport deve essere http (non http2)
# Verifica la configurazione ingress
az containerapp show \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --query "properties.configuration.ingress.transport" \
  --output tsv
# Deve restituire "http" (non "http2")

# Se necessario, forza http
az containerapp ingress update \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --transport http
```

### ❌ Il seed fallisce — FK constraint

```bash
# Verifica che lo schema di sistema esista
PGPASSWORD="$PG_ADMIN_PASSWORD" psql \
  -h "$PG_HOST" -U "$PG_ADMIN_USER" -d "$PG_DB_NAME" \
  -c "SELECT tablename FROM pg_tables WHERE schemaname = 'public';"

# Se mancano le tabelle, esegui il db:push manualmente
az containerapp exec \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --command "npx prisma db push --schema=prisma/schema_system.prisma --accept-data-loss"
```

### 📊 Comandi di monitoring utili

```bash
# Log in tempo reale
az containerapp logs show \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --follow

# Metriche CPU/memoria
az monitor metrics list \
  --resource $(az containerapp show -g "$RG" -n "$BACKEND_APP" --query id -o tsv) \
  --metric CpuUsage MemoryWorkingSetBytes \
  --interval PT5M \
  --output table

# Lista repliche attive
az containerapp replica list \
  --resource-group "$RG" \
  --name "$BACKEND_APP" \
  --output table
```

---

*DocuMind AI · Azure Deployment Guide · v1.0 · 2026-05-01*
