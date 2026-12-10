import { OCREngine } from './OCREngine.js';
import { OCR_PRICING } from '../../utils/constants.js';
import fs from 'fs';

/**
 * Azure Document Intelligence OCR Engine
 * Advanced cloud OCR for complex documents, tables, handwriting
 */
export class AzureDIEngine extends OCREngine {
  constructor(config = {}) {
    super(config);
    this.endpoint = config.endpoint || process.env.AZURE_DI_ENDPOINT;
    this.apiKey = config.apiKey || process.env.AZURE_DI_KEY;
    this.apiVersion = '2024-11-30';
  }

  async recognize(filePath, options = {}) {
    const defaultModel = process.env.AZURE_DI_MODEL || 'prebuilt-read';
    const { modelId = defaultModel, language } = options;
    const startTime = Date.now();

    if (!this.endpoint || !this.apiKey) {
      throw new Error('Azure DI credentials not configured');
    }

    // Read file as buffer
    const fileBuffer = fs.readFileSync(filePath);
    const mimeType = this._getMimeType(filePath);

    // Start analysis
    const analyzeUrl = `${this.endpoint}/documentintelligence/documentModels/${modelId}:analyze?api-version=${this.apiVersion}`;

    const analyzeResponse = await fetch(analyzeUrl, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': this.apiKey,
        'Content-Type': mimeType,
      },
      body: fileBuffer,
    });

    if (!analyzeResponse.ok) {
      const errText = await analyzeResponse.text();
      throw new Error(`Azure DI analyze failed: ${analyzeResponse.status} - ${errText}`);
    }

    // Get operation location for polling
    const operationLocation = analyzeResponse.headers.get('operation-location');
    if (!operationLocation) {
      throw new Error('Azure DI: No operation-location header returned');
    }

    // Poll for results
    let result;
    let attempts = 0;
    const maxAttempts = 60; // 60 seconds max

    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      attempts++;

      const pollResponse = await fetch(operationLocation, {
        headers: { 'Ocp-Apim-Subscription-Key': this.apiKey },
      });

      if (!pollResponse.ok) {
        throw new Error(`Azure DI polling failed: ${pollResponse.status}`);
      }

      result = await pollResponse.json();

      if (result.status === 'succeeded') break;
      if (result.status === 'failed') {
        throw new Error(`Azure DI analysis failed: ${JSON.stringify(result.error)}`);
      }
    }

    if (!result || result.status !== 'succeeded') {
      throw new Error('Azure DI analysis timed out');
    }

    // Process results
    const analyzeResult = result.analyzeResult || {};
    const pages = (analyzeResult.pages || []).map((page, idx) => ({
      pageNumber: idx + 1,
      text: (analyzeResult.content || '').substring(page.spans?.[0]?.offset || 0, (page.spans?.[0]?.offset || 0) + (page.spans?.[0]?.length || 0)),
      width: page.width,
      height: page.height,
      unit: page.unit,
      words: (page.words || []).map(w => ({
        text: w.content,
        confidence: w.confidence,
        bbox: w.polygon,
      })),
      lines: (page.lines || []).map(l => ({
        text: l.content,
        bbox: l.polygon,
      })),
    }));

    // Extract tables if present
    const tables = (analyzeResult.tables || []).map((table, idx) => ({
      tableIndex: idx,
      rowCount: table.rowCount,
      columnCount: table.columnCount,
      cells: (table.cells || []).map(cell => ({
        rowIndex: cell.rowIndex,
        columnIndex: cell.columnIndex,
        content: cell.content,
        kind: cell.kind,
      })),
    }));

    return {
      text: analyzeResult.content || '',
      confidence: pages.reduce((sum, p) => {
        const avgConf = p.words.reduce((s, w) => s + w.confidence, 0) / Math.max(p.words.length, 1);
        return sum + avgConf;
      }, 0) / Math.max(pages.length, 1),
      pages,
      tables,
      metadata: {
        engine: 'azure_di',
        modelId,
        pageCount: pages.length,
        tableCount: tables.length,
        processingTime: Date.now() - startTime,
      },
    };
  }

  _getMimeType(filePath) {
    const ext = filePath.split('.').pop().toLowerCase();
    const mimeMap = {
      pdf: 'application/pdf',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      png: 'image/png',
      tiff: 'image/tiff',
      tif: 'image/tiff',
      bmp: 'image/bmp',
    };
    return mimeMap[ext] || 'application/octet-stream';
  }

  getCapabilities() {
    return {
      engine: 'azure_di',
      label: 'Azure Document Intelligence',
      isLocal: false,
      supportedFormats: ['pdf', 'jpg', 'jpeg', 'png', 'tiff', 'bmp'],
      supportsPdf: true,
      supportsHandwriting: true,
      supportsTables: true,
      supportsLayout: true,
      prebuiltModels: ['prebuilt-read', 'prebuilt-layout', 'prebuilt-invoice', 'prebuilt-receipt', 'prebuilt-idDocument'],
      cost: 'pay-per-use',
    };
  }

  estimateCost(pageCount, usePrebuilt = false) {
    const pricing = usePrebuilt ? OCR_PRICING.azure_di.prebuilt : OCR_PRICING.azure_di.read;
    return {
      cost: pageCount * pricing,
      breakdown: { perPage: pricing, pages: pageCount, model: usePrebuilt ? 'prebuilt' : 'read' },
      label: `Azure DI (${usePrebuilt ? 'Prebuilt' : 'Read'})`,
    };
  }

  async testConnection() {
    const start = Date.now();
    try {
      if (!this.endpoint || !this.apiKey) {
        return { ok: false, message: 'Azure DI credentials not configured', latencyMs: 0 };
      }

      const response = await fetch(
        `${this.endpoint}/documentintelligence/documentModels?api-version=${this.apiVersion}`,
        { headers: { 'Ocp-Apim-Subscription-Key': this.apiKey } }
      );

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      return { ok: true, message: 'Connected to Azure DI', latencyMs: Date.now() - start };
    } catch (err) {
      return { ok: false, message: err.message, latencyMs: Date.now() - start };
    }
  }
}
