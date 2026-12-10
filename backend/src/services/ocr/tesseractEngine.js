import { createWorker } from 'tesseract.js';
import { OCREngine } from './OCREngine.js';
import { preprocessImage } from '../../utils/imageAnalyzer.js';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { getLogger } from '../../config/logger.js';
import { getOcrLanguages } from '../../config/locale.js';

const log = getLogger('tesseractEngine');

/**
 * Tesseract.js OCR Engine - Free, local OCR
 * Supports images directly and PDFs via pdf-to-img conversion
 */
export class TesseractEngine extends OCREngine {
  constructor(config = {}) {
    super(config);
    // Lingue dal profilo dei documenti (pack it-IT/ro-RO/es-ES) o da OCR_LANGUAGES.
    this.languages = config.languages || getOcrLanguages();
    this.loadedLanguages = null;
    this.worker = null;
  }

  /**
   * Opzioni di caricamento dei modelli. Di default tesseract.js li scarica dal CDN jsdelivr;
   * con TESSERACT_LANG_PATH (es. /usr/share/tessdata, i pacchetti tesseract-ocr-data-* del
   * worker) li legge dal disco: niente download, funziona anche senza internet.
   */
  _workerOptions() {
    const langPath = (process.env.TESSERACT_LANG_PATH || '').trim();
    return langPath ? { langPath, gzip: false, cacheMethod: 'none' } : {};
  }

  async _getWorker() {
    if (!this.worker) {
      this.worker = await createWorker(this.languages, 1, this._workerOptions());
      this.loadedLanguages = this.languages;
    }
    return this.worker;
  }

  /** Ricarica i modelli solo se la lingua richiesta è diversa da quella già caricata. */
  async _useLanguage(worker, language) {
    if (language && language !== this.loadedLanguages) {
      await worker.reinitialize(language);
      this.loadedLanguages = language;
    }
  }

  /**
   * Check if file is a PDF
   */
  _isPdf(filePath) {
    return path.extname(filePath).toLowerCase() === '.pdf';
  }

  /**
   * Convert PDF pages to PNG images using pdf-to-img
   * Returns array of temp image file paths
   */
  async _convertPdfToImages(filePath) {
    const { pdf } = await import('pdf-to-img');
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'documind-ocr-'));
    const imagePaths = [];

    try {
      const doc = await pdf(filePath, { scale: 2.0 }); // 2x scale for better OCR quality
      let pageNum = 0;
      for await (const image of doc) {
        pageNum++;
        const imgPath = path.join(tempDir, `page_${pageNum}.png`);
        fs.writeFileSync(imgPath, image);
        imagePaths.push(imgPath);
      }
    } catch (err) {
      // Cleanup on error
      this._cleanupFiles(imagePaths, tempDir);
      throw new Error(`PDF to image conversion failed: ${err.message}`);
    }

    return { imagePaths, tempDir };
  }

  /**
   * Cleanup temporary files and directory
   */
  _cleanupFiles(filePaths, tempDir) {
    for (const fp of filePaths) {
      try { if (fs.existsSync(fp)) fs.unlinkSync(fp); } catch (e) { /* ignore */ }
    }
    try { if (tempDir && fs.existsSync(tempDir)) fs.rmdirSync(tempDir); } catch (e) { /* ignore */ }
  }

  async recognize(filePath, options = {}) {
    const { preprocess = true, language } = options;
    const startTime = Date.now();

    // If it's a PDF, convert to images first then OCR each page
    if (this._isPdf(filePath)) {
      return this._recognizePdf(filePath, options);
    }

    // Direct image OCR
    return this._recognizeImage(filePath, options);
  }

  /**
   * OCR a PDF by converting pages to images first
   */
  async _recognizePdf(filePath, options = {}) {
    const { preprocess = true, language } = options;
    const startTime = Date.now();

    log.info('Converting PDF to images for OCR');
    const { imagePaths, tempDir } = await this._convertPdfToImages(filePath);
    log.info({ pageCount: imagePaths.length }, 'Converted pages to images');

    const allPages = [];
    let fullText = '';
    let totalConfidence = 0;

    try {
      const worker = await this._getWorker();
      await this._useLanguage(worker, language);

      for (let i = 0; i < imagePaths.length; i++) {
        let processedPath = imagePaths[i];

        // Preprocess if requested
        if (preprocess) {
          const preprocessedPath = processedPath.replace('.png', '_preprocessed.png');
          try {
            processedPath = await preprocessImage(imagePaths[i], preprocessedPath);
          } catch (e) {
            log.warn({ err: e.message, page: i + 1 }, 'Page preprocessing failed');
            processedPath = imagePaths[i];
          }
        }

        const result = await worker.recognize(processedPath);

        // Clean up preprocessed file
        if (processedPath !== imagePaths[i] && fs.existsSync(processedPath)) {
          try { fs.unlinkSync(processedPath); } catch (e) { /* ignore */ }
        }

        const pageText = result.data.text || '';
        const pageConfidence = result.data.confidence / 100;

        fullText += pageText + '\n\n';
        totalConfidence += pageConfidence;

        allPages.push({
          pageNumber: i + 1,
          text: pageText,
          confidence: pageConfidence,
          words: (result.data.words || []).map(w => ({
            text: w.text,
            confidence: w.confidence / 100,
            bbox: w.bbox,
          })),
        });

        log.info({ page: i + 1, totalPages: imagePaths.length, confidence: (pageConfidence * 100).toFixed(1) }, 'Page OCR complete');
      }
    } finally {
      // Always cleanup temp files
      this._cleanupFiles(imagePaths, tempDir);
    }

    const avgConfidence = imagePaths.length > 0 ? totalConfidence / imagePaths.length : 0;

    return {
      text: fullText.trim(),
      confidence: avgConfidence,
      pages: allPages,
      metadata: {
        engine: 'tesseract',
        language: this.languages,
        pageCount: imagePaths.length,
        processingTime: Date.now() - startTime,
        convertedFromPdf: true,
      },
    };
  }

  /**
   * OCR a single image file
   */
  async _recognizeImage(filePath, options = {}) {
    const { preprocess = true, language } = options;
    const startTime = Date.now();

    let processedPath = filePath;

    // Preprocess image if requested
    if (preprocess) {
      const ext = path.extname(filePath);
      const preprocessedPath = filePath.replace(ext, `_preprocessed${ext}`);
      try {
        processedPath = await preprocessImage(filePath, preprocessedPath);
      } catch (e) {
        log.warn({ err: e.message }, 'Preprocessing failed, using original');
        processedPath = filePath;
      }
    }

    try {
      const worker = await this._getWorker();

      await this._useLanguage(worker, language);

      const result = await worker.recognize(processedPath);

      // Clean up preprocessed file
      if (processedPath !== filePath && fs.existsSync(processedPath)) {
        fs.unlinkSync(processedPath);
      }

      return {
        text: result.data.text || '',
        confidence: result.data.confidence / 100, // normalize to 0-1
        pages: [{
          pageNumber: 1,
          text: result.data.text || '',
          confidence: result.data.confidence / 100,
          words: (result.data.words || []).map(w => ({
            text: w.text,
            confidence: w.confidence / 100,
            bbox: w.bbox,
          })),
        }],
        metadata: {
          engine: 'tesseract',
          language: this.languages,
          processingTime: Date.now() - startTime,
        },
      };
    } catch (err) {
      throw new Error(`Tesseract OCR failed: ${err.message}`);
    }
  }

  getCapabilities() {
    return {
      engine: 'tesseract',
      label: 'Tesseract.js (Locale)',
      isLocal: true,
      supportedFormats: ['jpg', 'jpeg', 'png', 'tiff', 'bmp', 'webp', 'pdf'],
      supportsPdf: true,
      supportsHandwriting: false,
      supportsTables: false,
      supportsLayout: false,
      languages: this.languages.split('+'),
      cost: 'free',
    };
  }

  estimateCost(pageCount) {
    return {
      cost: 0,
      breakdown: { perPage: 0, pages: pageCount },
      label: 'Gratuito (elaborazione locale)',
    };
  }

  async testConnection() {
    const start = Date.now();
    try {
      const worker = await this._getWorker();
      return {
        ok: true,
        message: 'Tesseract.js ready',
        languages: this.languages.split('+'),
        latencyMs: Date.now() - start,
      };
    } catch (err) {
      return { ok: false, message: err.message, latencyMs: Date.now() - start };
    }
  }

  async terminate() {
    if (this.worker) {
      await this.worker.terminate();
      this.worker = null;
    }
  }
}
