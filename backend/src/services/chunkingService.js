import { prisma } from '../config/database.js';

const TARGET_CHUNK_CHARS = 2048; // ~512 tokens
const OVERLAP_CHARS = 200;       // ~50 tokens

/**
 * ChunkingService - Splits documents into chunks for better RAG
 *
 * Strategy:
 * - Split by paragraphs (double newline)
 * - Keep tables as single units (don't split mid-table)
 * - Target ~512 tokens per chunk with ~50 token overlap
 */
export class ChunkingService {

  /**
   * Chunk a document and store chunks in the database
   */
  async chunkDocument(documentId) {
    const document = await prisma.document.findUnique({ where: { id: documentId } });
    if (!document) throw new Error('Document not found');
    if (!document.rawText) throw new Error('No text available for chunking');

    // Delete existing chunks for this document
    await prisma.documentChunk.deleteMany({ where: { documentId } });

    const chunks = this._splitIntoChunks(document.rawText);

    // Store chunks
    const created = [];
    for (let i = 0; i < chunks.length; i++) {
      const chunk = await prisma.documentChunk.create({
        data: {
          document: { connect: { id: documentId } },
          chunkIndex: i,
          content: chunks[i].content,
          metadata: {
            startChar: chunks[i].startChar,
            endChar: chunks[i].endChar,
            charCount: chunks[i].content.length,
            tokenEstimate: Math.ceil(chunks[i].content.length / 4),
            hasTable: chunks[i].hasTable,
          },
        },
      });
      created.push(chunk);
    }

    return {
      documentId,
      chunksCreated: created.length,
      avgChunkSize: Math.round(chunks.reduce((s, c) => s + c.content.length, 0) / chunks.length),
    };
  }

  /**
   * Split text into chunks respecting paragraph and table boundaries
   */
  _splitIntoChunks(text) {
    const blocks = this._parseBlocks(text);
    const chunks = [];
    let currentContent = '';
    let currentStart = 0;
    let hasTable = false;

    for (const block of blocks) {
      const wouldExceed = (currentContent.length + block.content.length) > TARGET_CHUNK_CHARS;

      // If adding this block would exceed target and we have content, finalize current chunk
      if (wouldExceed && currentContent.length > 0) {
        chunks.push({
          content: currentContent.trim(),
          startChar: currentStart,
          endChar: currentStart + currentContent.length,
          hasTable,
        });

        // Start new chunk with overlap from end of previous
        const overlapText = currentContent.slice(-OVERLAP_CHARS);
        currentContent = overlapText + '\n\n';
        currentStart = currentStart + currentContent.length - overlapText.length - 2;
        hasTable = false;
      }

      // If a single block exceeds target, force split it
      if (block.content.length > TARGET_CHUNK_CHARS) {
        if (currentContent.length > 0) {
          chunks.push({
            content: currentContent.trim(),
            startChar: currentStart,
            endChar: currentStart + currentContent.length,
            hasTable,
          });
          currentContent = '';
        }
        
        // Force split the massive block
        let blockText = block.content;
        let bStart = block.startChar;
        while (blockText.length > 0) {
          const chunkLen = Math.min(blockText.length, TARGET_CHUNK_CHARS + 500); // Allow slight overflow
          const fragment = blockText.substring(0, chunkLen);
          chunks.push({
            content: fragment.trim(),
            startChar: bStart,
            endChar: bStart + fragment.length,
            hasTable: block.isTable,
          });
          bStart += chunkLen;
          blockText = blockText.substring(chunkLen);
        }
        
        currentStart = bStart;
        continue;
      }

      currentContent += block.content + '\n\n';
      if (block.isTable) hasTable = true;
    }

    // Final chunk
    if (currentContent.trim().length > 0) {
      chunks.push({
        content: currentContent.trim(),
        startChar: currentStart,
        endChar: currentStart + currentContent.length,
        hasTable,
      });
    }

    return chunks;
  }

  /**
   * Parse text into semantic blocks (paragraphs and tables)
   */
  _parseBlocks(text) {
    const rawBlocks = text.split(/\n\s*\n/);
    const blocks = [];
    let charPos = 0;

    for (const raw of rawBlocks) {
      if (raw.trim().length === 0) {
        charPos += raw.length + 2;
        continue;
      }

      const isTable = this._isTableBlock(raw);

      blocks.push({
        content: raw.trim(),
        startChar: charPos,
        endChar: charPos + raw.length,
        isTable,
      });

      charPos += raw.length + 2; // +2 for the \n\n separator
    }

    return blocks;
  }

  /**
   * Detect if a text block is a table
   */
  _isTableBlock(text) {
    const lines = text.trim().split('\n');
    if (lines.length < 2) return false;

    // Markdown tables: lines with | separators
    const pipeLines = lines.filter(l => l.includes('|') && l.trim().startsWith('|'));
    if (pipeLines.length >= 2) return true;

    // Tab-separated: multiple tabs per line
    const tabLines = lines.filter(l => (l.match(/\t/g) || []).length >= 2);
    if (tabLines.length >= 2) return true;

    // Separator lines (---+--- patterns)
    const sepLines = lines.filter(l => /^[-+|=\s]+$/.test(l.trim()));
    if (sepLines.length >= 1 && lines.length >= 3) return true;

    return false;
  }
}
