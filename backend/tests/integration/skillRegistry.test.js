import { skillRegistry } from '../../src/services/skills/SkillRegistry.js';
import fs from 'fs';
import path from 'path';

describe('SkillRegistry Integration Tests', () => {
  beforeEach(() => {
    skillRegistry.clearCache();
  });

  test('should load an existing skill file and perform interpolation', async () => {
    const prompt = await skillRegistry.load('classify/classify', {
      paContext: 'CONTESTO_PA',
      categoriesList: '1. Fattura\n2. Determina'
    });
    
    // Il contesto PA ora è scritto nella skill (niente più segnaposto {{paContext}}):
    // si verifica l'interpolazione di {{categoriesList}} e il contenuto base del file.
    expect(prompt).toContain('1. Fattura');
    expect(prompt).toContain('2. Determina');
    expect(prompt).toContain('Sei un esperto classificatore');
    expect(prompt).not.toContain('{{categoriesList}}');
  });

  test('should throw error for non-existent skill', async () => {
    await expect(skillRegistry.load('invalid/skill')).rejects.toThrow(/Skill non trovata/);
  });

  test('should fallback to default if override is null', async () => {
    const prompt = await skillRegistry.loadWithOverride('classify/classify', {
      paContext: 'CONTESTO_PA',
      categoriesList: 'Fattura'
    }, null);

    expect(prompt).toContain('Fattura');
    expect(prompt).toContain('Sei un esperto classificatore');
  });

  test('should use override template if provided', async () => {
    const overrideTemplate = `Override template per {{category}}: {{paContext}}`;
    const prompt = await skillRegistry.loadWithOverride('extract/fattura', {
      paContext: 'CONTESTO_PA',
      category: 'Fattura'
    }, overrideTemplate);

    expect(prompt).toBe('Override template per Fattura: CONTESTO_PA');
  });

  test('should cache loaded skills', async () => {
    // Prima chiamata: carica da disco
    await skillRegistry.load('classify/classify', { paContext: 'TEST', categoriesList: '' });
    expect(skillRegistry._cache.has('classify/classify')).toBe(true);

    // Modifichiamo temporaneamente la cache
    skillRegistry._cache.set('classify/classify', 'Cached skill content {{test}}');

    const prompt = await skillRegistry.load('classify/classify', { test: '123' });
    expect(prompt).toBe('Cached skill content 123');
  });

  test('should load dynamically generated extract skills (e.g. fattura)', async () => {
    const prompt = await skillRegistry.load('extract/fattura', {
      paContext: 'CONTESTO_PA'
    });
    
    expect(prompt).toContain('Estrazione campi fattura');
    expect(prompt).toContain('"cedente"'); // campo specifico della fattura
  });

  test('should load assistant rag skill', async () => {
    const prompt = await skillRegistry.load('assistant/rag_assistant', {
      paContext: 'CONTESTO_PA_ASSISTANT'
    });
    
    expect(prompt).toContain('DocuMind AI Assistant');
    expect(prompt).toContain('get_document_status');
    expect(prompt).toContain('search_documents');
  });
});
