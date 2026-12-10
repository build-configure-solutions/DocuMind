import { getDefaultProvider, createLLMProvider } from './llm/providerFactory.js';
import { EmbeddingService } from './embeddingService.js';
import { prisma, systemPrisma } from '../config/database.js';
import { tenantContext } from '../context.js';
import { v4 as uuidv4 } from 'uuid';
import { PA_SYSTEM_PROMPT } from '../utils/paSystemPrompt.js';
import { getLogger } from '../config/logger.js';

const log = getLogger('assistantService');

import { skillRegistry } from './skills/SkillRegistry.js';

/**
 * Assistant Service - RAG-based AI chat for document analysis
 */
export class AssistantService {
  constructor(providerName, modelOptions = {}) {
    this.provider = providerName
      ? createLLMProvider(providerName, modelOptions)
      : getDefaultProvider();
    this.embeddingService = new EmbeddingService();
  }

  /**
   * Process a chat message and generate a response
   */
  async chat(userId, message, options = {}) {
    const { sessionId: rawSessionId, documentId = null, providerName, model, dipartimentoId, progettoId } = options;
    const sessionId = rawSessionId || uuidv4();

    const provider = providerName
      ? createLLMProvider(providerName, { model })
      : this.provider;

    const docConnect = documentId ? { document: { connect: { id: documentId } } } : {};

    await prisma.chatMessage.create({
      data: {
        user: { connect: { id: userId } },
        sessionId,
        role: 'user',
        content: message,
        ...docConnect,
      },
    });

    const context = await this._buildContext(message, documentId, sessionId, userId, { dipartimentoId, progettoId });

    let messages = [
      { role: 'user', content: `${context.text}\n\nDOMANDA UTENTE: ${message}` }
    ];

    const ASSISTANT_TOOLS = [
      {
        name: 'get_document_status',
        description: 'Ottiene lo stato di elaborazione corrente di un singolo documento, e dettagli sulla qualità e classificazione',
        input_schema: {
          type: 'object',
          properties: {
            document_id: { type: 'string', description: 'ID del documento' }
          },
          required: ['document_id']
        }
      },
      {
        name: 'get_pending_reviews',
        description: 'Ottiene la lista dei documenti che necessitano di revisione manuale (status = REVIEWING)',
        input_schema: {
          type: 'object',
          properties: {},
        }
      },
      {
        name: 'get_recent_documents',
        description: 'Recupera gli ultimi N documenti caricati nel sistema, ordinati per data di caricamento decrescente. Usare per domande su "ultimo documento", "documenti recenti", "cosa ho caricato".',
        input_schema: {
          type: 'object',
          properties: {
            limit: { type: 'number', description: 'Numero di documenti (default 5, max 10)' },
            uploadedByMe: { type: 'boolean', description: 'Se true, solo documenti dell\'utente corrente' }
          }
        }
      },
      {
        name: 'search_documents',
        description: 'Ricerca semantica nel corpus documenti dell\'ente per parola chiave o concetto. NON usare per domande su recency o "ultimo documento" — usare get_recent_documents.',
        input_schema: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Testo da cercare' },
            category: { type: 'string', description: 'Filtra per categoria documento' },
            dateFrom: { type: 'string', description: 'Data inizio periodo ISO 8601' },
            dateTo: { type: 'string', description: 'Data fine periodo ISO 8601' }
          },
          required: ['query']
        }
      },
      {
        name: 'get_compliance_summary',
        description: 'Riepilogo conformità documenti per categoria o periodo',
        input_schema: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            period: { type: 'string', description: 'es. 30d, 90d, 1y' }
          }
        }
      }
    ];

    const systemPrompt = await skillRegistry.load('assistant/rag_assistant', { paContext: PA_SYSTEM_PROMPT });

    let llmTemperature = 0.1;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
        const metaTemp = tenant?.metadata?.llmTemperature;
        if (typeof metaTemp === 'number') llmTemperature = metaTemp;
      }
    } catch (_) { /* fallback */ }
    const assistantTemperature = Math.min(1.0, llmTemperature + 0.3);

    let result = await provider.complete(messages, {
      systemPrompt,
      temperature: assistantTemperature,
      maxTokens: 2048,
      tools: ASSISTANT_TOOLS
    });

    let finalContent = result.content;
    let toolUseCount = 0;

    while (result.stopReason === 'tool_use' && toolUseCount < 3) {
      toolUseCount++;

      // Use normalized assistantMessage so the format matches whichever provider is active
      messages.push(result.assistantMessage);

      const toolResultItems = [];

      for (const call of (result.toolCalls || [])) {
        let toolOutput = '';
        try {
          if (call.name === 'get_document_status') {
             const docId = call.input.document_id;
             const d = await prisma.document.findUnique({ where: { id: docId } });
             toolOutput = d ? JSON.stringify({ filename: d.filename, status: d.status, category: d.finalCategory, quality: d.qualityScore }) : JSON.stringify({ error: 'Document not found' });
          } else if (call.name === 'get_pending_reviews') {
             const docs = await prisma.document.findMany({ where: { status: 'REVIEWING' }, take: 10 });
             toolOutput = JSON.stringify({ documents: docs.map(d => ({ id: d.id, name: d.filename, confidence: d.autoConfidence })) });
          } else if (call.name === 'get_recent_documents') {
             const limit = Math.min(call.input.limit || 5, 10);
             const where = call.input.uploadedByMe ? { uploadedById: userId } : {};
             const docs = await prisma.document.findMany({
               where,
               orderBy: { createdAt: 'desc' },
               take: limit,
               select: { id: true, originalName: true, finalCategory: true, status: true, createdAt: true, rawText: true, extractedFields: true }
             });
             toolOutput = JSON.stringify({
               documents: docs.map(d => ({
                 id: d.id,
                 name: d.originalName,
                 category: d.finalCategory || 'non classificato',
                 status: d.status,
                 uploadedAt: d.createdAt,
                 summary: (d.rawText || '').substring(0, 800),
                 fields: d.extractedFields,
               }))
             });
          } else if (call.name === 'search_documents') {
             const sq = call.input.query;
             const cat = call.input.category;
             const filters = cat ? { finalCategory: cat } : {};
             const similarDocs = await this.embeddingService.searchSimilar(sq, 5, 0.4, 'hybrid', filters, { preferReplica: true });
             toolOutput = JSON.stringify({
               results: similarDocs.map(d => ({ id: d.id, name: d.originalName, uploadedAt: d.createdAt, text: d.rawText?.substring(0, 500) }))
             });
          } else if (call.name === 'get_compliance_summary') {
             const cat = call.input.category;
             const whereParams = cat ? { document: { finalCategory: cat } } : {};
             const compRes = await prisma.complianceResult.groupBy({
               by: ['passed'],
               where: whereParams,
               _count: { passed: true }
             });
             toolOutput = JSON.stringify({ summary: compRes });
          } else {
             toolOutput = JSON.stringify({ error: 'Unknown tool' });
          }
        } catch(e) {
          toolOutput = JSON.stringify({ error: e.message });
        }

        toolResultItems.push({ tool_use_id: call.id, content: toolOutput });
      }

      // formatToolResults() returns provider-specific messages (Anthropic vs OpenAI/Ollama format)
      for (const msg of provider.formatToolResults(toolResultItems)) {
        messages.push(msg);
      }

      // Call LLM again with results
      result = await provider.complete(messages, {
        systemPrompt,
        temperature: assistantTemperature,
        maxTokens: 2048,
        tools: ASSISTANT_TOOLS
      });

      if (result.content) {
        finalContent += (finalContent ? '\n\n' : '') + result.content;
      }
    }

    const assistantMessage = await prisma.chatMessage.create({
      data: {
        user: { connect: { id: userId } },
        sessionId,
        role: 'assistant',
        content: finalContent || '[Nessuna risposta testuale generata]',
        metadata: {
          provider: result.provider,
          model: result.model,
          usage: result.usage,
          contextDocuments: context.documentIds || [],
          toolCallsCount: toolUseCount
        },
        ...docConnect,
      },
    });

    return {
      sessionId,
      message: {
        id: assistantMessage.id,
        role: 'assistant',
        content: finalContent || '[Nessuna risposta testuale generata]',
        createdAt: assistantMessage.createdAt,
      },
      usage: result.usage,
    };
  }

  /**
   * Stream a chat response
   */
  async *chatStream(userId, message, options = {}) {
    const { sessionId: rawSessionId, documentId = null, dipartimentoId, progettoId } = options;
    const sessionId = rawSessionId || uuidv4();

    const docConnect = documentId ? { document: { connect: { id: documentId } } } : {};

    // Save user message
    await prisma.chatMessage.create({
      data: { user: { connect: { id: userId } }, sessionId, role: 'user', content: message, ...docConnect },
    });

    // Build context
    const context = await this._buildContext(message, documentId, sessionId, userId, { dipartimentoId, progettoId });
    const fullPrompt = `${context.text}\n\nDOMANDA UTENTE: ${message}`;

    let fullResponse = '';

    const systemPrompt = await skillRegistry.load('assistant/rag_assistant', { paContext: PA_SYSTEM_PROMPT });

    let llmTemperature = 0.1;
    try {
      const tenantSlug = tenantContext.getStore()?.tenantSlug;
      if (tenantSlug) {
        const tenant = await systemPrisma.tenant.findUnique({ where: { slug: tenantSlug }, select: { metadata: true } });
        const metaTemp = tenant?.metadata?.llmTemperature;
        if (typeof metaTemp === 'number') llmTemperature = metaTemp;
      }
    } catch (_) { /* fallback */ }
    const assistantTemperature = Math.min(1.0, llmTemperature + 0.3);

    for await (const chunk of this.provider.stream(fullPrompt, {
      systemPrompt,
      temperature: assistantTemperature,
      maxTokens: 2048,
    })) {
      fullResponse += chunk.chunk;
      yield chunk;
    }

    // Save full response
    await prisma.chatMessage.create({
      data: {
        user: { connect: { id: userId } },
        sessionId,
        role: 'assistant',
        content: fullResponse,
        ...docConnect,
      },
    });
  }

  /**
   * Build RAG context from relevant documents
   * Priority: (1) pinned documentId, (2) semantic search, (3) fallback to user's recent docs
   */
  async _buildContext(query, documentId, sessionId, userId, filters = {}) {
    let contextParts = [];
    let documentIds = [];

    // If specific document is referenced, include it
    if (documentId) {
      const doc = await prisma.document.findUnique({ where: { id: documentId } });
      if (doc) {
        contextParts.push(this._formatDocument(doc));
        documentIds.push(doc.id);
      }
    }

    if (documentId) {
      filters.documentId = documentId;
    }

    // Semantic search for related documents
    let semanticOk = false;
    try {
      const similarDocs = await this.embeddingService.searchSimilar(query, 10, 0.4, 'hybrid', filters, { preferReplica: true });
      for (const doc of similarDocs) {
        if (!documentIds.includes(doc.id)) {
          const rawLen = (doc.rawText || '').length;
          const contentStr = rawLen > 4000
            ? (doc.rawText || '').substring(0, 4000) + '... [Testo troncato]'
            : doc.rawText;

          contextParts.push(`📄 ${doc.originalName} (${doc.finalCategory || 'non classificato'}, similarità: ${(doc.similarity * 100).toFixed(0)}%${doc.matchedChunk !== undefined ? `, chunk: ${doc.matchedChunk}` : ''}):\n${contentStr}`);
          // Don't register the document ID for chunks to prevent deduplication collisions
        }
      }
      semanticOk = true;
    } catch (e) {
      log.warn({ err: e.message }, 'Semantic search unavailable — falling back to recent user documents');
    }

    // Always include recent documents — prevents hallucinations on meta-queries like
    // "last uploaded document". Semantic search alone can't answer recency questions.
    try {
      const recentWhere = userId
        ? { uploadedById: userId }
        : { status: { in: ['COMPLETED', 'CLASSIFIED'] } };

      if (filters.dipartimentoId) {
        recentWhere.OR = [
          { dipartimentoId: filters.dipartimentoId },
          { uploadedById: userId },
        ];
        delete recentWhere.uploadedById;
      } else if (filters.progettoId) {
        recentWhere.OR = [
          { progettoId: filters.progettoId },
          { uploadedById: userId },
        ];
        delete recentWhere.uploadedById;
      }

      const recentDocs = await prisma.document.findMany({
        where: recentWhere,
        orderBy: { createdAt: 'desc' },
        take: 3,
        select: {
          id: true,
          originalName: true,
          finalCategory: true,
          rawText: true,
          extractedFields: true,
          validationResults: true,
          status: true,
          createdAt: true,
        },
      });

      const newRecent = recentDocs.filter(d => !documentIds.includes(d.id));
      if (newRecent.length > 0) {
        const recentBlock = `ULTIMI DOCUMENTI CARICATI (ordinati per data, più recente primo):\n` +
          newRecent.map((d, i) =>
            `[#${i + 1} — caricato ${d.createdAt.toLocaleString('it-IT')}]\n` + this._formatDocument(d)
          ).join('\n\n---\n\n');
        contextParts.unshift(recentBlock);
        newRecent.forEach(d => documentIds.push(d.id));
      }
    } catch (e) {
      log.warn({ err: e.message }, 'Recent documents query failed');
    }

    // If semantic search also failed and context is still empty, log it
    if (!semanticOk && contextParts.length === 0) {
      log.warn('Both semantic search and recent docs failed — context is empty');
    }

    // Include recent conversation history
    const history = await prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });

    let contextStr = '';

    if (contextParts.length > 0) {
      contextStr = `DOCUMENTI DI CONTESTO:\n\n${contextParts.join('\n\n---\n\n')}`;
    }

    if (history.length > 0) {
      const historyStr = history
        .reverse()
        .slice(0, -1)
        .map(m => `${m.role === 'user' ? 'UTENTE' : 'ASSISTENTE'}: ${m.content.substring(0, 500)}`)
        .join('\n');

      if (historyStr) {
        contextStr += `\n\nSTORICO CONVERSAZIONE:\n${historyStr}`;
      }
    }

    return { text: contextStr, documentIds };
  }

  _formatDocument(doc) {
    const fields = doc.extractedFields ? `\nCAMPI ESTRATTI: ${JSON.stringify(doc.extractedFields, null, 2)}` : '';
    const validation = doc.validationResults ? `\nVALIDAZIONE: ${JSON.stringify(doc.validationResults)}` : '';

    return `📄 ${doc.originalName} (${doc.finalCategory || 'non classificato'}):
${(doc.rawText || '').substring(0, 2000)}${fields}${validation}`;
  }

  /**
   * Get chat history for a session
   */
  async getHistory(sessionId) {
    return prisma.chatMessage.findMany({
      where: { sessionId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, role: true, content: true, createdAt: true, metadata: true },
    });
  }

  /**
   * Get all sessions for a user
   */
  async getSessions(userId) {
    const sessions = await prisma.chatMessage.findMany({
      where: { userId },
      distinct: ['sessionId'],
      orderBy: { createdAt: 'desc' },
      select: { sessionId: true, createdAt: true, content: true },
    });

    return sessions.map(s => ({
      sessionId: s.sessionId,
      firstMessage: s.content.substring(0, 100),
      createdAt: s.createdAt,
    }));
  }

  /**
   * Delete a session
   */
  async deleteSession(sessionId) {
    await prisma.chatMessage.deleteMany({ where: { sessionId } });
  }
}
