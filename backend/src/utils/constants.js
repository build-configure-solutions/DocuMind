// Document categories — Pubblica Amministrazione italiana.
// Sorgente unica: services/skills/pack/categories.generated.js (rigenerata dallo Skill Studio
// a partire dal "pack" attivo). Qui ri-esportata nella shape storica {id, label, icon}.
import { CATEGORIES } from '../services/skills/pack/categories.generated.js';

export const DOCUMENT_CATEGORIES = CATEGORIES.map(({ id, label, icon }) => ({ id, label, icon }));

// LLM Pricing per 1M tokens (input / output)
export const LLM_PRICING = {
  'claude-sonnet-4-20250514': { input: 3.0, output: 15.0, provider: 'claude' },
  'claude-sonnet-4-6': { input: 3.0, output: 15.0, provider: 'claude' },
  'claude-3-5-haiku-20241022': { input: 0.25, output: 1.25, provider: 'claude' },
  'gpt-4o': { input: 2.5, output: 10.0, provider: 'openai' },
  'gpt-4o-mini': { input: 0.15, output: 0.60, provider: 'openai' },
  'gpt-4.1-mini': { input: 0.40, output: 1.60, provider: 'openai' },
  'gpt-4.1': { input: 2.0, output: 8.0, provider: 'openai' },
  'llama3:8b': { input: 0, output: 0, provider: 'ollama' },
  'default': { input: 0, output: 0, provider: 'unknown' },
};

// OCR Pricing
export const OCR_PRICING = {
  tesseract: { perPage: 0, label: 'Gratuito (locale)' },
  azure_di: {
    read: 0.0015, // $1.50 per 1000 pages
    prebuilt: 0.01, // $10 per 1000 pages
    label: 'Azure Document Intelligence',
  },
};

// Quality thresholds
export const QUALITY_THRESHOLDS = {
  MIN_RESOLUTION: 150, // DPI
  GOOD_RESOLUTION: 300,
  NOISE_THRESHOLD: 0.3,
  SKEW_THRESHOLD: 5, // degrees
  COMPLEXITY_SIMPLE: 0.3,
  COMPLEXITY_MEDIUM: 0.6,
  CLASSIFICATION_CONFIDENCE_THRESHOLD: 0.7,
};

// Processing steps (legacy)
export const PROCESSING_STEPS = [
  'upload',
  'quality_analysis',
  'template_generation',
  'routing',
  'ocr_processing',
  'llm_processing',
  'classification',
  'extraction',
  'validation',
  'embedding',
  'completed',
];

// Pipeline steps with Italian labels
export const PIPELINE_STEPS = [
  { key: 'quality_analysis', label: 'Analisi Qualità', icon: '🔍' },
  { key: 'text_extraction', label: 'Estrazione Testo / OCR', icon: '📄' },
  { key: 'classification', label: 'Classificazione', icon: '🏷️' },
  { key: 'template', label: 'Generazione Template', icon: '📋' },
  { key: 'extraction', label: 'Estrazione Campi', icon: '🔎' },
  { key: 'validation', label: 'Validazione', icon: '✅' },
  { key: 'embedding', label: 'Indicizzazione', icon: '📐' },
];

// Supported file types
export const FILE_TYPES = {
  IMAGE: ['image/jpeg', 'image/png', 'image/tiff', 'image/bmp', 'image/webp'],
  PDF: ['application/pdf'],
  DOCUMENT: [
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  // #6: fogli di calcolo — testo letto direttamente dalle celle (nessun OCR)
  SPREADSHEET: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
    'application/vnd.ms-excel.sheet.macroEnabled.12', // .xlsm
    'application/vnd.ms-excel', // .xls (legacy binario)
  ],
};

// Estensioni foglio di calcolo (i browser usano mimetype incoerenti per xlsx/xls)
export const SPREADSHEET_EXTENSIONS = ['.xlsx', '.xlsm', '.xls'];
