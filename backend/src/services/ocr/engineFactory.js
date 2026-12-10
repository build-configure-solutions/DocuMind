import { TesseractEngine } from './tesseractEngine.js';
import { AzureDIEngine } from './azureDIEngine.js';

const engines = new Map();

/**
 * Create or retrieve an OCR engine instance
 */
export function createOCREngine(engineName, options = {}) {
  if (engines.has(engineName)) {
    return engines.get(engineName);
  }

  let engine;
  switch (engineName) {
    case 'tesseract':
      engine = new TesseractEngine(options);
      break;
    case 'azure_di':
      engine = new AzureDIEngine(options);
      break;
    default:
      engine = new TesseractEngine(options);
  }

  engines.set(engineName, engine);
  return engine;
}

/**
 * Get all available OCR engines info
 */
export async function getAvailableEngines() {
  const results = [];

  const tesseract = createOCREngine('tesseract');
  const tesseractTest = await tesseract.testConnection();
  results.push({ ...tesseract.getCapabilities(), status: tesseractTest });

  try {
    const azureDI = createOCREngine('azure_di');
    const azureTest = await azureDI.testConnection();
    results.push({ ...azureDI.getCapabilities(), status: azureTest });
  } catch (e) {
    results.push({ engine: 'azure_di', label: 'Azure DI', status: { ok: false, message: e.message } });
  }

  return results;
}
