/**
 * Registry degli step di pipeline (SCALE-3b).
 *
 * Ogni modulo espone { key, run(ctx) } con ctx = { documentId, opts, emitStep,
 * ...input dallo step precedente }. La logica è quella del monolite, estratta
 * 1:1: il golden-master (pipeline-golden.test.js) è il guardiano della parità.
 *
 * Usato sia dall'orchestratore monolitico (esecuzione sequenziale in-process)
 * sia dai worker per-stadio del flow BullMQ (un job per step).
 */
import * as qualityAnalysis from './qualityAnalysis.js';
import * as textExtraction from './textExtraction.js';
import * as classification from './classification.js';
import * as template from './template.js';
import * as embedding from './embedding.js';
import * as extraction from './extraction.js';
import * as validation from './validation.js';

export const steps = {
  [qualityAnalysis.key]: qualityAnalysis,
  [textExtraction.key]: textExtraction,
  [classification.key]: classification,
  [template.key]: template,
  [embedding.key]: embedding,
  [extraction.key]: extraction,
  [validation.key]: validation,
};

export { qualityAnalysis, textExtraction, classification, template, embedding, extraction, validation };
