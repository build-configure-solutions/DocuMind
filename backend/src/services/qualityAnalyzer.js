import { analyzeImageQuality } from '../utils/imageAnalyzer.js';
import { detectFileType } from '../utils/fileDetector.js';
import { QUALITY_THRESHOLDS, OCR_PRICING } from '../utils/constants.js';
import { digitalTextQualityScore, DIGITAL_TEXT_OCR_THRESHOLD } from '../utils/textQuality.js';

/**
 * Quality Analyzer - Evaluates document quality and complexity
 * Recommends the best OCR engine based on analysis
 */
export class QualityAnalyzer {
  /**
   * Analyze a document and recommend processing method
   */
  async analyze(filePath, mimeType) {
    const fileInfo = await detectFileType(filePath, mimeType);

    let qualityMetrics = {};
    let complexityFactors = {};

    // Qualità REALE del testo per i PDF digitali (al posto del 95% fisso): guida la scelta
    // OCR vs PDFParse anche per i digitali con layer di testo debole/sporco.
    // #6: i fogli di calcolo hanno testo "tabellare" (TSV) che il punteggio qualità
    // testo penalizzerebbe erroneamente → li escludiamo (nessun rischio di route OCR).
    const digitalTextQuality = (fileInfo.isDigital && fileInfo.hasText && !fileInfo.isSpreadsheet)
      ? digitalTextQualityScore(fileInfo.extractedText, fileInfo.pageCount)
      : null;

    if (fileInfo.isImage || !fileInfo.isDigital) {
      // Analyze image quality
      qualityMetrics = await analyzeImageQuality(filePath);

      // Assess complexity
      complexityFactors = {
        lowResolution: qualityMetrics.estimatedDPI < QUALITY_THRESHOLDS.GOOD_RESOLUTION,
        highNoise: qualityMetrics.noiseLevel > QUALITY_THRESHOLDS.NOISE_THRESHOLD,
        poorContrast: qualityMetrics.contrast < 0.4,
        // Heuristic: large images with high detail likely contain tables/complex layout
        likelyHasTables: qualityMetrics.megapixels > 2 && qualityMetrics.contrast > 0.5,
        possibleHandwriting: qualityMetrics.contrast < 0.3 && qualityMetrics.noiseLevel > 0.4,
      };
    }

    // Calculate complexity level
    const complexityScore = this._calculateComplexity(fileInfo, qualityMetrics, complexityFactors);
    const complexityLevel = complexityScore < 0.3 ? 'low' : complexityScore < 0.6 ? 'medium' : 'high';

    // Generate recommendation
    const recommendation = this._recommend(fileInfo, qualityMetrics, complexityFactors, complexityLevel, digitalTextQuality);

    return {
      fileInfo: {
        isDigital: fileInfo.isDigital,
        isImage: fileInfo.isImage,
        isPdf: fileInfo.isPdf,
        hasText: fileInfo.hasText,
        pageCount: fileInfo.pageCount,
        textLength: fileInfo.textLength,
      },
      qualityScore: qualityMetrics.qualityScore || (digitalTextQuality != null ? digitalTextQuality : (fileInfo.isDigital ? 0.95 : 0.5)),
      complexityLevel,
      complexityScore: Math.round(complexityScore * 100) / 100,
      qualityDetails: {
        ...qualityMetrics,
        ...complexityFactors,
      },
      recommendation,
      extractedText: fileInfo.isDigital ? fileInfo.extractedText : null,
    };
  }

  _calculateComplexity(fileInfo, quality, factors) {
    if (fileInfo.isDigital && fileInfo.hasText) {
      return 0.1; // Digital PDFs are simple to process
    }

    let score = 0.3; // base for non-digital

    if (factors.lowResolution) score += 0.15;
    if (factors.highNoise) score += 0.15;
    if (factors.poorContrast) score += 0.1;
    if (factors.likelyHasTables) score += 0.15;
    if (factors.possibleHandwriting) score += 0.25;

    return Math.min(score, 1);
  }

  _recommend(fileInfo, quality, factors, complexity, digitalTextQuality = null) {
    // #6: foglio di calcolo → testo dalle celle, mai OCR. Percorso "LLM" diretto
    // (il router usa il testo già estratto senza invocare alcun motore OCR/LLM).
    if (fileInfo.isSpreadsheet) {
      return {
        primaryRoute: 'LLM',
        engine: null,
        reason: 'Foglio di calcolo: testo letto direttamente dalle celle, nessun OCR necessario.',
        alternativeRoute: null,
        confidence: 0.99,
      };
    }

    // Digital PDF con testo di BASSA qualità (layer parziale/sporco) → meglio OCR di
    // pdf-parse: il testo estratto sarebbe incompleto/glitchato e degraderebbe l'LLM.
    if (fileInfo.isDigital && fileInfo.hasText &&
        digitalTextQuality != null && digitalTextQuality < DIGITAL_TEXT_OCR_THRESHOLD) {
      return {
        primaryRoute: 'OCR',
        engine: 'azure_di',
        reason: `PDF digitale ma testo estratto di bassa qualità (${Math.round(digitalTextQuality * 100)}%): layer di testo parziale o sporco. OCR (Azure DI) consigliato per un'estrazione affidabile.`,
        alternativeRoute: 'LLM',
        alternativeEngine: null,
        alternativeTradeoff: 'Usa il testo di pdf-parse (gratis) ma potenzialmente incompleto o sporco.',
        confidence: 0.7,
        costComparison: {
          azure_di: { cost: fileInfo.pageCount * OCR_PRICING.azure_di.read, estimatedAccuracy: 0.92 },
          llm: { cost: 0, estimatedAccuracy: digitalTextQuality },
        },
      };
    }

    // Digital PDF (testo di buona qualità) → LLM directly
    if (fileInfo.isDigital && fileInfo.hasText) {
      return {
        primaryRoute: 'LLM',
        engine: null,
        reason: 'Documento digitale con testo estraibile. Elaborazione diretta via LLM.',
        alternativeRoute: null,
        confidence: 0.95,
      };
    }

    // Handwriting or very complex → Azure DI
    if (factors.possibleHandwriting || complexity === 'high') {
      return {
        primaryRoute: 'OCR',
        engine: 'azure_di',
        reason: complexity === 'high'
          ? 'Documento complesso (possibili tabelle, layout articolato). Azure DI garantisce maggiore accuratezza.'
          : 'Possibile presenza di scrittura a mano. Azure DI supporta il riconoscimento handwriting.',
        alternativeRoute: 'OCR',
        alternativeEngine: 'tesseract',
        alternativeTradeoff: 'Costo zero ma possibile perdita significativa di accuratezza.',
        confidence: 0.85,
        costComparison: {
          azure_di: { cost: fileInfo.pageCount * OCR_PRICING.azure_di.read, estimatedAccuracy: 0.92 },
          tesseract: { cost: 0, estimatedAccuracy: 0.55 },
        },
      };
    }

    // Tables likely → Azure DI recommended, Tesseract possible
    if (factors.likelyHasTables) {
      return {
        primaryRoute: 'OCR',
        engine: 'azure_di',
        reason: 'Probabile presenza di tabelle. Azure DI ha un modello layout ottimizzato.',
        alternativeRoute: 'OCR',
        alternativeEngine: 'tesseract',
        alternativeTradeoff: 'Le tabelle potrebbero non essere estratte correttamente.',
        confidence: 0.75,
        costComparison: {
          azure_di: { cost: fileInfo.pageCount * OCR_PRICING.azure_di.prebuilt, estimatedAccuracy: 0.90 },
          tesseract: { cost: 0, estimatedAccuracy: 0.65 },
        },
      };
    }

    // Simple image, good quality → Tesseract is fine
    if (quality.qualityScore > 0.6 && complexity === 'low') {
      return {
        primaryRoute: 'OCR',
        engine: 'tesseract',
        reason: 'Documento semplice con buona qualità. Tesseract locale è sufficiente e gratuito.',
        alternativeRoute: 'OCR',
        alternativeEngine: 'azure_di',
        alternativeTradeoff: 'Maggiore accuratezza ma con costo aggiuntivo.',
        confidence: 0.80,
        costComparison: {
          tesseract: { cost: 0, estimatedAccuracy: 0.82 },
          azure_di: { cost: fileInfo.pageCount * OCR_PRICING.azure_di.read, estimatedAccuracy: 0.95 },
        },
      };
    }

    // Medium complexity → Tesseract with preprocessing, Azure as alternative
    return {
      primaryRoute: 'OCR',
      engine: 'tesseract',
      reason: 'Complessità media. Tesseract con preprocessing dovrebbe dare risultati accettabili.',
      alternativeRoute: 'OCR',
      alternativeEngine: 'azure_di',
      alternativeTradeoff: 'Risultati più accurati, specialmente per layout complessi.',
      confidence: 0.70,
      costComparison: {
        tesseract: { cost: 0, estimatedAccuracy: 0.72 },
        azure_di: { cost: fileInfo.pageCount * OCR_PRICING.azure_di.read, estimatedAccuracy: 0.90 },
      },
    };
  }
}
