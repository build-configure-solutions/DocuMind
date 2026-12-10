import OpenAI, { AzureOpenAI } from 'openai';
import { pool, readPool } from '../config/database.js';
import pgvector from 'pgvector/pg';
import { prisma } from '../config/database.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('embeddingService');

/**
 * Client embedding deterministico (EMBEDDING_MOCK=true): vettore pseudo-casuale
 * seedato dall'hash FNV-1a del testo, poi normalizzato. Stesso testo → stesso
 * vettore, testi diversi → vettori diversi: la ricerca semantica resta sensata
 * nei test (similarità massima per testo identico) senza chiamate di rete.
 */
function makeMockEmbeddingClient(dimensions) {
  const fnv1a = (str) => {
    let h = 0x811c9dc5;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h >>> 0;
  };
  const mulberry32 = (seed) => () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = seed;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const embed = (text) => {
    const rand = mulberry32(fnv1a(String(text)));
    const v = Array.from({ length: dimensions }, () => rand() * 2 - 1);
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
    return v.map((x) => x / norm);
  };
  return {
    embeddings: {
      create: async ({ input }) => {
        const inputs = Array.isArray(input) ? input : [input];
        const totalChars = inputs.reduce((s, t) => s + String(t).length, 0);
        return {
          data: inputs.map((t, index) => ({ index, embedding: embed(t) })),
          usage: { prompt_tokens: Math.ceil(totalChars / 4), total_tokens: Math.ceil(totalChars / 4) },
        };
      },
    },
  };
}

/**
 * Embedding Service - Generate and store document/chunk embeddings in pgVector
 * Supports hybrid search (semantic + keyword) with Reciprocal Rank Fusion
 */
export class EmbeddingService {
  constructor() {
    // Lazy-init: env vars may not be loaded at import time (dotenv runs after ESM imports)
    this._openai = null;
    this._model = null;
    this._via = null;          // Etichetta provider (per log)
    this.dimensions = 1536;
  }

  /** BL-001: forza la ricostruzione del client dopo un cambio di config provider. */
  resetClient() {
    this._openai = null;
    this._model = null;
    this._via = null;
  }

  /**
   * BL-008: flag globale per disabilitare gli embeddings.
   * Quando true, tutti i metodi public ritornano subito senza errore
   * (chunking/RAG continuano, ma senza ricerca semantica).
   */
  get isDisabled() {
    return process.env.EMBEDDING_DISABLED === 'true';
  }

  /**
   * Lazily initialize the embedding client. Priorità di lookup:
   *   1. Azure AI Foundry  (AZURE_AI_FOUNDRY_ENDPOINT + AZURE_AI_FOUNDRY_KEY) — BL-007
   *   2. Azure OpenAI      (AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_KEY/API_KEY)
   *   3. OpenAI direct     (OPENAI_API_KEY non placeholder)
   *
   * Per Foundry il modello (es. "text-embedding-ada-002") deve essere il
   * NOME DEL DEPLOYMENT sull'endpoint Foundry, non il nome model OpenAI.
   * Si può overridare via AZURE_AI_FOUNDRY_EMBEDDING_DEPLOYMENT.
   */
  _getClient() {
    if (this._openai) return this._openai;

    // EMBEDDING_MOCK=true → client deterministico per golden-master e load test:
    // vettori 1536-dim derivati dall'hash del testo (stesso testo → stesso vettore),
    // nessuna chiamata di rete. Stessa interfaccia del client OpenAI (embeddings.create).
    if (process.env.EMBEDDING_MOCK === 'true') {
      this._openai = makeMockEmbeddingClient(this.dimensions);
      this._model = 'mock-embedding';
      this._via = 'Mock (deterministic)';
      log.info({ via: this._via, model: this._model }, 'Embedding provider initialized');
      return this._openai;
    }

    const foundryEndpoint = process.env.AZURE_AI_FOUNDRY_ENDPOINT;
    const foundryKey      = process.env.AZURE_AI_FOUNDRY_KEY;
    const azureEndpoint   = process.env.AZURE_OPENAI_ENDPOINT;
    const azureApiKey     = process.env.AZURE_OPENAI_KEY || process.env.AZURE_OPENAI_API_KEY;
    const apiVersion      = process.env.AZURE_OPENAI_API_VERSION || '2025-04-01-preview';

    if (foundryEndpoint && foundryKey) {
      // Azure AI Foundry — endpoint OpenAI-compatible.
      // L'AzureOpenAI SDK richiede un endpoint base; per Foundry usiamo
      // l'endpoint nudo (l'SDK aggiunge il path /openai/deployments/<model>).
      this._openai = new AzureOpenAI({
        endpoint:   foundryEndpoint,
        apiKey:     foundryKey,
        apiVersion,
      });
      this._model = process.env.AZURE_AI_FOUNDRY_EMBEDDING_DEPLOYMENT
                 || process.env.EMBEDDING_MODEL
                 || 'text-embedding-ada-002';
      this._via = 'Azure AI Foundry';
    } else if (azureEndpoint && azureApiKey) {
      this._openai = new AzureOpenAI({
        endpoint:   azureEndpoint,
        apiKey:     azureApiKey,
        apiVersion,
      });
      this._model = process.env.EMBEDDING_MODEL || 'text-embedding-ada-002';
      this._via = 'Azure OpenAI Service';
    } else if (process.env.OPENAI_API_KEY && !process.env.OPENAI_API_KEY.startsWith('sk-your-')) {
      this._openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
      this._model = process.env.EMBEDDING_MODEL || 'text-embedding-ada-002';
      this._via = 'OpenAI Direct';
    } else {
      throw new Error(
        'No embedding provider configured. Set one of:\n' +
        '  - AZURE_AI_FOUNDRY_ENDPOINT + AZURE_AI_FOUNDRY_KEY (with embedding deployment)\n' +
        '  - AZURE_OPENAI_ENDPOINT + AZURE_OPENAI_KEY (or AZURE_OPENAI_API_KEY)\n' +
        '  - OPENAI_API_KEY (sk-...)\n' +
        'Or set EMBEDDING_DISABLED=true to operate without semantic search.'
      );
    }

    log.info({ via: this._via, model: this._model }, 'Embedding provider initialized');
    return this._openai;
  }

  get openai() { return this._getClient(); }
  get model() { return this._model || process.env.AZURE_AI_FOUNDRY_EMBEDDING_DEPLOYMENT || process.env.EMBEDDING_MODEL || 'text-embedding-ada-002'; }
  get via() { return this._via; }

  /**
   * Generate embedding for text
   */
  async generateEmbedding(text) {
    if (this.isDisabled) return null;   // BL-008: degraded mode

    // 8192 tokens max for OpenAI embeddings. Safely truncate to ~20k chars
    const truncatedText = text.substring(0, 20000);

    const response = await this.openai.embeddings.create({
      model: this.model,
      input: truncatedText,
    });

    return response.data[0].embedding;
  }

  /**
   * Generate embeddings for MANY texts in batched API requests (SCALE-1a).
   *
   * Sostituisce N round-trip sequenziali con poche chiamate batch: l'API embeddings
   * (OpenAI/Azure/Foundry) accetta un array di input e ritorna `data[]` con `index`
   * allineato all'ordine di input. La dimensione del batch è configurabile via
   * EMBEDDING_BATCH_SIZE (default 16, prudente per i deployment Azure).
   *
   * @param {string[]} texts
   * @returns {Promise<(number[]|null)[]>} vettori allineati a `texts`
   *          (null per gli slice falliti → un errore non fa perdere tutto il resto)
   */
  async generateEmbeddingsBatch(texts) {
    if (this.isDisabled) return texts.map(() => null);          // BL-008: degraded mode
    if (!Array.isArray(texts) || texts.length === 0) return [];

    // 8192 token/input max → troncamento prudente a ~20k char (come generateEmbedding)
    const inputs = texts.map((t) => (t || '').substring(0, 20000));
    const batchSize = Math.max(1, parseInt(process.env.EMBEDDING_BATCH_SIZE) || 16);

    const out = new Array(inputs.length).fill(null);
    for (let start = 0; start < inputs.length; start += batchSize) {
      const slice = inputs.slice(start, start + batchSize);
      try {
        const response = await this.openai.embeddings.create({
          model: this.model,
          input: slice,
        });
        // `index` è relativo allo slice → riallinea alla posizione globale
        response.data.forEach((item, pos) => {
          const idx = typeof item.index === 'number' ? item.index : pos;
          out[start + idx] = item.embedding;
        });
      } catch (e) {
        log.warn({ err: e.message, batchStart: start, batchSize: slice.length }, 'Embedding batch failed');
      }
    }
    return out;
  }

  /**
   * SCALE-1b: esegue fn(client) su una connessione del pool tenant DENTRO una transazione
   * con `SET LOCAL search_path`. Sicuro col transaction pooling (PgBouncer): lo schema è
   * impostato per-TRANSAZIONE, non per-connessione (che col pooling non sarebbe affidabile).
   * pgvector.registerTypes resta valido (è lato-client, sul connection object del pool).
   */
  async _withTenantTx(fn, { read = false } = {}) {
    // Fase 5: read=true → usa il pool della replica (readPool) per le SOLE letture che
    // tollerano il lag (ricerca dell'assistente). Le scritture restano sul primary.
    const targetPool = read ? readPool : pool;
    const schema = targetPool.dbSchema; // via proxy → store.(read)pool.dbSchema (da tenantManager)
    if (!schema || !/^[a-zA-Z0-9_]+$/.test(schema)) {
      throw new Error(`embeddingService: schema tenant assente o non valido ("${schema}")`);
    }
    const client = await targetPool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SET LOCAL search_path TO "${schema}", public`);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try { await client.query('ROLLBACK'); } catch { /* ignore */ }
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Store document-level embedding in pgVector
   */
  async storeDocumentEmbedding(documentId, text) {
    if (this.isDisabled) {
      log.debug({ documentId }, 'Embedding disabled — skipping document embedding');
      return { documentId, dimensions: 0, skipped: true };
    }

    const embedding = await this.generateEmbedding(text);

    await this._withTenantTx((client) =>
      client.query('UPDATE "Document" SET embedding = $1 WHERE id = $2', [pgvector.toSql(embedding), documentId])
    );

    return { documentId, dimensions: embedding.length };
  }

  /**
   * Store chunk-level embeddings for a document
   */
  async storeChunkEmbeddings(documentId) {
    if (this.isDisabled) {
      log.info({ documentId }, 'Embedding disabled — skipping chunk embeddings (full-text search still available)');
      return { documentId, chunksEmbedded: 0, skipped: true };
    }

    const chunks = await prisma.documentChunk.findMany({
      where: { documentId },
      orderBy: { chunkIndex: 'asc' },
    });

    if (chunks.length === 0) {
      // Fallback: store whole document embedding
      const doc = await prisma.document.findUnique({ where: { id: documentId } });
      if (doc?.rawText) {
        return this.storeDocumentEmbedding(documentId, doc.rawText);
      }
      return { documentId, chunksEmbedded: 0 };
    }

    // SCALE-1a: un SOLO batch di embeddings per tutti i chunk + il doc-level (se presente).
    // Niente N round-trip sequenziali e — soprattutto — nessuna connessione DB tenuta
    // occupata durante l'I/O di rete (che con pool max=5 affamava l'intero tenant).
    const doc = await prisma.document.findUnique({
      where: { id: documentId },
      select: { rawText: true },
    });
    const hasDocText = !!doc?.rawText;

    const inputs = chunks.map((c) => c.content);
    if (hasDocText) inputs.push(doc.rawText); // doc-level embedding nello STESSO batch

    // 1) Genera TUTTI gli embeddings PRIMA di toccare il DB (connessione non bloccata sull'I/O)
    const vectors = await this.generateEmbeddingsBatch(inputs);
    const docVector = hasDocText ? vectors[chunks.length] : null;

    // 2) Acquisisci la connessione SOLO per le scritture (rapide, locali), in una transazione
    //    con SET LOCAL search_path (SCALE-1b: transaction-pooling safe + scritture atomiche).
    const embedded = await this._withTenantTx(async (client) => {
      let n = 0;
      for (let i = 0; i < chunks.length; i++) {
        const v = vectors[i];
        if (!v) continue; // slice fallito → salta questo chunk (come prima, non blocca gli altri)
        await client.query(
          'UPDATE "DocumentChunk" SET embedding = $1 WHERE id = $2',
          [pgvector.toSql(v), chunks[i].id]
        );
        n++;
      }
      // Whole-document embedding per backward compatibility (doc-level search / searchByCategory)
      if (docVector) {
        await client.query(
          'UPDATE "Document" SET embedding = $1 WHERE id = $2',
          [pgvector.toSql(docVector), documentId]
        );
      }
      return n;
    });

    return { documentId, chunksEmbedded: embedded, totalChunks: chunks.length };
  }

  /**
   * Hybrid search: combines semantic similarity + keyword matching
   * Uses Reciprocal Rank Fusion (RRF) to merge results
   */
  async searchSimilar(queryText, limit = 5, threshold = 0.5, mode = 'hybrid', filters = {}, { preferReplica = false } = {}) {
    // Fase 5: preferReplica=true instrada la ricerca sulla read-replica. Lo passano SOLO i
    // chiamanti che tollerano il lag (assistantService, query utente); il RAG in ingestion
    // (extractorService) usa il default false → primary (read-after-write sui chunk nuovi).
    // BL-008: in degraded mode, force keyword search (semantic richiede embedding)
    if (this.isDisabled) {
      if (mode === 'semantic') {
        log.warn('Embedding disabled — semantic search unavailable, falling back to keyword');
      }
      return this._searchKeyword(queryText, limit, filters, preferReplica);
    }

    if (mode === 'keyword') return this._searchKeyword(queryText, limit, filters, preferReplica);
    if (mode === 'semantic') return this._searchSemantic(queryText, limit, threshold, filters, preferReplica);

    // Hybrid: run both in parallel, merge with RRF
    const [semanticResults, keywordResults] = await Promise.all([
      this._searchSemantic(queryText, limit * 2, threshold, filters, preferReplica).catch(() => []),
      this._searchKeyword(queryText, limit * 2, filters, preferReplica).catch(() => []),
    ]);

    return this._reciprocalRankFusion(semanticResults, keywordResults, limit);
  }

  /**
   * Semantic search via pgVector cosine similarity
   * Searches both document and chunk embeddings
   */
  async _searchSemantic(queryText, limit = 5, threshold = 0.5, filters = {}, preferReplica = false) {
    const queryEmbedding = await this.generateEmbedding(queryText);

    return this._withTenantTx(async (client) => {
      let docConditions = ['embedding IS NOT NULL'];
      let docParams = [pgvector.toSql(queryEmbedding), limit];
      let dIdx = 3;
      
      let chunkConditions = ['dc.embedding IS NOT NULL'];
      let chunkParams = [pgvector.toSql(queryEmbedding), limit];
      let cIdx = 3;
      
      if (filters.dipartimentoId) {
        docConditions.push(`"dipartimentoId" = $${dIdx++}`);
        docParams.push(filters.dipartimentoId);
        
        chunkConditions.push(`d."dipartimentoId" = $${cIdx++}`);
        chunkParams.push(filters.dipartimentoId);
      }
      if (filters.progettoId) {
        docConditions.push(`"progettoId" = $${dIdx++}`);
        docParams.push(filters.progettoId);
        
        chunkConditions.push(`d."progettoId" = $${cIdx++}`);
        chunkParams.push(filters.progettoId);
      }
      if (filters.documentId) {
        docConditions.push(`id = $${dIdx++}`);
        docParams.push(filters.documentId);
        
        chunkConditions.push(`dc."documentId" = $${cIdx++}`);
        chunkParams.push(filters.documentId);
      }

      // Search document-level embeddings
      const docResult = await client.query(
        `SELECT id, "originalName", "finalCategory", "rawText",
                1 - (embedding <=> $1) as similarity
         FROM "Document"
         WHERE ${docConditions.join(' AND ')}
         ORDER BY embedding <=> $1
         LIMIT $2`,
        docParams
      );

      // Search chunk-level embeddings
      const chunkResult = await client.query(
        `SELECT dc.id as "chunkId", dc."documentId", dc.content, dc."chunkIndex", dc.metadata,
                d."originalName", d."finalCategory",
                1 - (dc.embedding <=> $1) as similarity
         FROM "DocumentChunk" dc
         JOIN "Document" d ON d.id = dc."documentId"
         WHERE ${chunkConditions.join(' AND ')}
         ORDER BY dc.embedding <=> $1
         LIMIT $2`,
        chunkParams
      );

      const seen = new Map();
      for (const row of chunkResult.rows) {
        if (row.similarity >= threshold && !seen.has(row.chunkId)) {
          seen.set(row.chunkId, {
            id: row.chunkId, // Use chunkId instead of documentId to allow multiple chunks from same doc
            documentId: row.documentId,
            originalName: row.originalName,
            finalCategory: row.finalCategory,
            rawText: row.content, // Use chunk content instead of full doc
            similarity: row.similarity,
            matchedChunk: row.chunkIndex,
            source: 'chunk',
          });
        }
      }

      for (const row of docResult.rows) {
        if (row.similarity >= threshold && !seen.has(row.id)) {
          seen.set(row.id, {
            ...row,
            source: 'document',
          });
        }
      }

      return Array.from(seen.values())
        .sort((a, b) => b.similarity - a.similarity)
        .slice(0, limit);
    }, { read: preferReplica });
  }

  /**
   * Keyword search using PostgreSQL ILIKE
   */
  async _searchKeyword(queryText, limit = 5, filters = {}, preferReplica = false) {
    return this._withTenantTx(async (client) => {
      // Split query into terms, search for each
      const terms = queryText.split(/\s+/).filter(t => t.length > 2);
      if (terms.length === 0) return [];

      let conditions = ['"rawText" IS NOT NULL'];
      let params = [];
      let pIdx = 1;
      
      if (filters.dipartimentoId) {
        conditions.push(`"dipartimentoId" = $${pIdx++}`);
        params.push(filters.dipartimentoId);
      }
      if (filters.progettoId) {
        conditions.push(`"progettoId" = $${pIdx++}`);
        params.push(filters.progettoId);
      }
      if (filters.documentId) {
        conditions.push(`id = $${pIdx++}`);
        params.push(filters.documentId);
      }

      // Build ILIKE conditions for each term
      const kwConditions = terms.map(_ => `"rawText" ILIKE $${pIdx++}`).join(' AND ');
      if (kwConditions) conditions.push(`(${kwConditions})`);
      
      for (const t of terms) {
        params.push(`%${t}%`);
      }
      params.push(limit);

      const result = await client.query(
        `SELECT id, "originalName", "finalCategory",
                SUBSTRING("rawText", 1, 500) as "rawText"
         FROM "Document"
         WHERE ${conditions.join(' AND ')}
         LIMIT $${pIdx}`,
        params
      );

      // Assign a simple relevance score based on term frequency
      return result.rows.map(row => ({
        ...row,
        similarity: 0.5, // baseline for keyword matches
        source: 'keyword',
      }));
    }, { read: preferReplica });
  }

  /**
   * Reciprocal Rank Fusion (RRF) to merge semantic and keyword results
   * RRF score = sum(1 / (k + rank)) for each result list
   */
  _reciprocalRankFusion(semanticResults, keywordResults, limit) {
    const K = 60; // standard RRF constant
    const scores = new Map();

    // Score semantic results
    semanticResults.forEach((item, rank) => {
      const key = item.id;
      if (!scores.has(key)) scores.set(key, { item, score: 0 });
      scores.get(key).score += 1 / (K + rank);
    });

    // Score keyword results
    keywordResults.forEach((item, rank) => {
      const key = item.id;
      if (!scores.has(key)) scores.set(key, { item, score: 0 });
      scores.get(key).score += 1 / (K + rank);
    });

    return Array.from(scores.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ item, score }) => ({
        ...item,
        similarity: score,
        source: 'hybrid',
      }));
  }

  /**
   * Search within a specific category
   */
  async searchByCategory(queryText, category, limit = 5) {
    if (this.isDisabled) {
      log.warn({ category }, 'Embedding disabled — searchByCategory returning empty results');
      return [];
    }

    const queryEmbedding = await this.generateEmbedding(queryText);

    return this._withTenantTx(async (client) => {
      const result = await client.query(
        `SELECT id, "originalName", "rawText",
                1 - (embedding <=> $1) as similarity
         FROM "Document"
         WHERE embedding IS NOT NULL AND "finalCategory" = $3
         ORDER BY embedding <=> $1
         LIMIT $2`,
        [pgvector.toSql(queryEmbedding), limit, category]
      );

      return result.rows;
    });
  }
}
