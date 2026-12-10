import { describe, test, expect } from '@jest/globals';
import {
  parsePdfDate, analyzeMetadata, analyzeRevisions, analyzeActiveContent, computeForensicStatus,
} from '../../src/services/forensic/pdfForensics.js';
import {
  isForensicCleared, isCertifiedSource, getForensicConfig, analyzeFile, analyzeForensic,
  combineForensicStatus, signatureRequiredViolation, isForensicBlocking, FORENSIC_PASSING_STATES,
} from '../../src/services/forensic/forensicService.js';

describe('parsePdfDate', () => {
  test('parsa "D:YYYYMMDDHHmmSS"', () => {
    const d = parsePdfDate("D:20240115103000+01'00'");
    expect(d).toBeInstanceOf(Date);
    expect(d.getUTCFullYear()).toBe(2024);
    expect(d.getUTCMonth()).toBe(0);
    expect(d.getUTCDate()).toBe(15);
  });
  test('input non valido → null', () => {
    expect(parsePdfDate('')).toBeNull();
    expect(parsePdfDate(null)).toBeNull();
    expect(parsePdfDate('boh')).toBeNull();
  });
});

describe('analyzeMetadata', () => {
  test('ModDate < CreationDate → warning mod_before_create', () => {
    const f = analyzeMetadata({ CreationDate: 'D:20240115100000', ModDate: 'D:20240110100000' });
    expect(f.some((x) => x.code === 'mod_before_create' && x.severity === 'warning')).toBe(true);
  });
  test('ModDate > CreationDate → info modified_after_creation', () => {
    const f = analyzeMetadata({ CreationDate: 'D:20240110100000', ModDate: 'D:20240115100000' });
    expect(f.some((x) => x.code === 'modified_after_creation' && x.severity === 'info')).toBe(true);
  });
  test('data di creazione assente → info', () => {
    const f = analyzeMetadata({ Producer: 'X' });
    expect(f.some((x) => x.code === 'missing_creation_date')).toBe(true);
  });
  test('software multipli da XMP History → warning multiple_producers', () => {
    const xmp = '<stEvt:softwareAgent>Word</stEvt:softwareAgent><stEvt:softwareAgent>Acrobat</stEvt:softwareAgent>';
    const f = analyzeMetadata({ CreationDate: 'D:20240115100000' }, xmp);
    expect(f.some((x) => x.code === 'multiple_producers')).toBe(true);
  });
});

describe('analyzeRevisions', () => {
  test('conta i %%EOF (revisioni incrementali)', () => {
    const buf = Buffer.from('%PDF-1.7\n...content...%%EOF\n...更新...%%EOF\n');
    const { revisions, findings } = analyzeRevisions(buf);
    expect(revisions).toBe(2);
    expect(findings.some((x) => x.code === 'incremental_updates')).toBe(true);
  });
  test('un solo %%EOF → nessun finding', () => {
    const { revisions, findings } = analyzeRevisions(Buffer.from('%PDF-1.7 body %%EOF'));
    expect(revisions).toBe(1);
    expect(findings).toHaveLength(0);
  });
});

describe('analyzeActiveContent', () => {
  test('JavaScript incorporato → warning', () => {
    const f = analyzeActiveContent(Buffer.from('<< /Type /Action /JavaScript (app.alert) >>'));
    expect(f.some((x) => x.code === 'active_content' && x.kind === 'JavaScript')).toBe(true);
  });
  test('EmbeddedFile → warning', () => {
    const f = analyzeActiveContent(Buffer.from('<< /Type /Filespec /EmbeddedFile 3 0 R >>'));
    expect(f.some((x) => x.kind === 'EmbeddedFile')).toBe(true);
  });
  test('PDF pulito → nessun finding', () => {
    expect(analyzeActiveContent(Buffer.from('%PDF-1.7 plain text body'))).toHaveLength(0);
  });
});

describe('computeForensicStatus', () => {
  test('nessun finding → CLEAN/none', () => {
    expect(computeForensicStatus([])).toEqual({ status: 'CLEAN', riskLevel: 'none' });
  });
  test('un warning → WARNING/medium', () => {
    expect(computeForensicStatus([{ severity: 'warning' }])).toEqual({ status: 'WARNING', riskLevel: 'medium' });
  });
  test('solo info → CLEAN/low', () => {
    expect(computeForensicStatus([{ severity: 'info' }])).toEqual({ status: 'CLEAN', riskLevel: 'low' });
  });
  test('un error → TAMPERED/high', () => {
    expect(computeForensicStatus([{ severity: 'error' }])).toEqual({ status: 'TAMPERED', riskLevel: 'high' });
  });
});

describe('isForensicCleared (gate)', () => {
  test('stati che passano', () => {
    for (const s of FORENSIC_PASSING_STATES) expect(isForensicCleared(s)).toBe(true);
  });
  test('WARNING blocca di default, passa se blockOnWarning=false', () => {
    expect(isForensicCleared('WARNING')).toBe(false);
    expect(isForensicCleared('WARNING', { blockOnWarning: false })).toBe(true);
  });
  test('TAMPERED/PENDING/null bloccano', () => {
    expect(isForensicCleared('TAMPERED')).toBe(false);
    expect(isForensicCleared('PENDING')).toBe(false);
    expect(isForensicCleared(null)).toBe(false);
  });
});

describe('isCertifiedSource', () => {
  test('match in lista', () => {
    expect(isCertifiedSource('pec', ['pec', 'api:erp'])).toBe(true);
    expect(isCertifiedSource('manual', ['pec'])).toBe(false);
    expect(isCertifiedSource('', ['pec'])).toBe(false);
  });
});

describe('getForensicConfig', () => {
  test('default sicuri (opt-in OFF, WARNING blocca)', () => {
    const c = getForensicConfig({});
    expect(c.enabled).toBe(false);
    expect(c.blockOnWarning).toBe(true);
    expect(c.certifiedSources).toEqual([]);
  });
  test('legge da metadata.forensic', () => {
    const c = getForensicConfig({ forensic: { enabled: true, blockOnWarning: false, certifiedSources: ['pec'] } });
    expect(c.enabled).toBe(true);
    expect(c.blockOnWarning).toBe(false);
    expect(c.certifiedSources).toEqual(['pec']);
  });
});

describe('analyzeFile', () => {
  test('non-PDF → CLEAN (analisi limitata in Fase 1)', async () => {
    const r = await analyzeFile('/tmp/x.png', 'image/png');
    expect(r.status).toBe('CLEAN');
    expect(r.report.type).toBe('non-pdf');
  });
});

describe('combineForensicStatus (Fase 2)', () => {
  test('INVALID_SIGNATURE sovrascrive lo stato metadati', () => {
    expect(combineForensicStatus('CLEAN', { status: 'INVALID_SIGNATURE' })).toBe('INVALID_SIGNATURE');
    expect(combineForensicStatus('WARNING', { status: 'INVALID_SIGNATURE' })).toBe('INVALID_SIGNATURE');
  });
  test('VALID/UNSIGNED/UNVERIFIED/null non cambiano lo stato metadati', () => {
    expect(combineForensicStatus('CLEAN', { status: 'VALID_SIGNATURE' })).toBe('CLEAN');
    expect(combineForensicStatus('WARNING', { status: 'UNSIGNED' })).toBe('WARNING');
    expect(combineForensicStatus('CLEAN', { status: 'UNVERIFIED' })).toBe('CLEAN');
    expect(combineForensicStatus('CLEAN', null)).toBe('CLEAN');
  });
});

describe('analyzeForensic', () => {
  test('signatureCheck off → come analyzeFile (non-PDF CLEAN, nessuna firma)', async () => {
    const r = await analyzeForensic('/tmp/x.png', 'image/png', { signatureCheck: false });
    expect(r.status).toBe('CLEAN');
    expect(r.report.signature).toBeUndefined();
  });
  test('signatureCheck on ma non-PDF → nessuna chiamata al verifier', async () => {
    const r = await analyzeForensic('/tmp/x.png', 'image/png', { signatureCheck: true, verifierUrl: 'http://127.0.0.1:1' });
    expect(r.status).toBe('CLEAN');
    expect(r.report.signature).toBeUndefined();
  });
  test('imageForensics off + immagine → nessuna analisi immagine', async () => {
    const r = await analyzeForensic('/tmp/x.jpg', 'image/jpeg', { imageForensics: false });
    expect(r.report.image).toBeUndefined();
  });
});

describe('getForensicConfig (Fase 2)', () => {
  test('signatureCheck default false, letto da metadata', () => {
    expect(getForensicConfig({}).signatureCheck).toBe(false);
    expect(getForensicConfig({ forensic: { signatureCheck: true } }).signatureCheck).toBe(true);
  });
  test('imageForensics default false, letto da metadata', () => {
    expect(getForensicConfig({}).imageForensics).toBe(false);
    expect(getForensicConfig({ forensic: { imageForensics: true } }).imageForensics).toBe(true);
  });
});

describe('signatureRequiredViolation (gate categoria)', () => {
  test('categoria non richiesta → nessuna violazione', () => {
    expect(signatureRequiredViolation({ signature: { status: 'UNSIGNED' } }, 'fattura', ['determina'])).toBe(false);
  });
  test('categoria richiesta + non firmato → violazione', () => {
    expect(signatureRequiredViolation({ signature: { status: 'UNSIGNED' } }, 'determina', ['determina'])).toBe(true);
    expect(signatureRequiredViolation({ signature: { signed: false } }, 'determina', ['determina'])).toBe(true);
    expect(signatureRequiredViolation(null, 'determina', ['determina'])).toBe(true);
    expect(signatureRequiredViolation({}, 'determina', ['determina'])).toBe(true);
  });
  test('categoria richiesta + firma valida → nessuna violazione', () => {
    expect(signatureRequiredViolation({ signature: { status: 'VALID_SIGNATURE', signed: true } }, 'determina', ['determina'])).toBe(false);
  });
  test('categoria assente / lista vuota → nessuna violazione', () => {
    expect(signatureRequiredViolation({ signature: { signed: false } }, null, ['determina'])).toBe(false);
    expect(signatureRequiredViolation({ signature: { signed: false } }, 'determina', [])).toBe(false);
  });
});

describe('isForensicBlocking', () => {
  test('stati bloccanti vs non', () => {
    expect(isForensicBlocking('UNSIGNED')).toBe(true);
    expect(isForensicBlocking('INVALID_SIGNATURE')).toBe(true);
    expect(isForensicBlocking('TAMPERED')).toBe(true);
    expect(isForensicBlocking('CLEAN')).toBe(false);
    expect(isForensicBlocking('OVERRIDDEN')).toBe(false);
    expect(isForensicBlocking(null)).toBe(false);
  });
});

// ─── Storia delle revisioni (Producer per revisione) ───────────────────────────
import {
  decodePdfLiteral, extractRevisionInfo, analyzeRevisionHistory, isPdfEditor, extractXmp,
} from '../../src/services/forensic/pdfForensics.js';

// PDF sintetico: ogni revisione = segmento con /Info e %%EOF
const rev = (producer, modDate, extra = '') =>
  `1 0 obj << /Producer (${producer}) /ModDate (D:${modDate}) >> endobj ${extra}\nstartxref\n0\n%%EOF\n`;

describe('decodePdfLiteral', () => {
  test('escape ottali e parentesi', () => {
    expect(decodePdfLiteral('Foxit PDF Editor 13\\0560')).toBe('Foxit PDF Editor 13.0');
    expect(decodePdfLiteral('D\\07220261002')).toBe('D:20261002');
    expect(decodePdfLiteral('a\\(b\\)c')).toBe('a(b)c');
  });
  test('UTF-16BE con BOM', () => {
    expect(decodePdfLiteral('\\376\\377\\000A\\000B')).toBe('AB');
  });
});

describe('extractRevisionInfo', () => {
  test('Producer e ModDate di ogni revisione, anche con escape', () => {
    const buf = Buffer.from('%PDF-1.4\n' + rev('ReportLab PDF Library', '20260910110000')
      + rev('Foxit PDF Editor 13\\0560', '20261002093000') + rev('iLovePDF', '20261118231500'), 'latin1');
    const info = extractRevisionInfo(buf);
    expect(info.map(r => r.producer)).toEqual(['ReportLab PDF Library', 'Foxit PDF Editor 13.0', 'iLovePDF']);
    expect(info[1].modDate).toBe('2026-10-02T09:30:00.000Z');
    expect(info.every(r => r.signed === false)).toBe(true);
  });
  test('Producer esadecimale e revisione firmata (/ByteRange)', () => {
    const buf = Buffer.from('1 0 obj << /Producer <4142> >> endobj\n%%EOF\n'
      + '2 0 obj << /ByteRange [0 10 20 30] /Producer (Dike) >> endobj\n%%EOF\n', 'latin1');
    const info = extractRevisionInfo(buf);
    expect(info[0].producer).toBe('AB');
    expect(info[1]).toMatchObject({ producer: 'Dike', signed: true });
  });
});

describe('analyzeRevisionHistory', () => {
  test('software diverso + editor PDF → due warning', () => {
    const f = analyzeRevisionHistory([
      { index: 1, producer: 'ReportLab PDF Library', signed: false },
      { index: 2, producer: 'Foxit PDF Editor 13.0', signed: false },
      { index: 3, producer: 'iLovePDF', signed: false },
    ]);
    expect(f.map(x => x.code)).toEqual(['producer_changed', 'edited_with_pdf_editor']);
    expect(f.every(x => x.severity === 'warning')).toBe(true);
    expect(f[0].producers).toEqual(['ReportLab PDF Library', 'Foxit PDF Editor 13.0', 'iLovePDF']);
  });
  test('stesso software in tutte le revisioni (es. compilazione modulo) → nessun finding', () => {
    expect(analyzeRevisionHistory([
      { index: 1, producer: 'LibreOffice 7.6', signed: false },
      { index: 2, producer: 'LibreOffice 7.6', signed: false },
    ])).toEqual([]);
  });
  test('revisione che aggiunge solo la firma → nessun warning per cambio software', () => {
    expect(analyzeRevisionHistory([
      { index: 1, producer: 'Microsoft Word', signed: false },
      { index: 2, producer: 'Dike GoSign', signed: true },
    ])).toEqual([]);
  });
  test('una sola revisione → nessun finding', () => {
    expect(analyzeRevisionHistory([{ index: 1, producer: 'iLovePDF', signed: false }])).toEqual([]);
  });
});

describe('isPdfEditor / extractXmp', () => {
  test('riconosce editor noti, non i generatori', () => {
    expect(isPdfEditor('Foxit PDF Editor 13.0')).toBe(true);
    expect(isPdfEditor('iLovePDF')).toBe(true);
    expect(isPdfEditor('ReportLab PDF Library')).toBe(false);
    expect(isPdfEditor(null)).toBe(false);
  });
  test('estrae il blocco XMP non compresso', () => {
    const x = extractXmp(Buffer.from('abc<x:xmpmeta xmlns:x="adobe:ns:meta/"><a/></x:xmpmeta>def', 'latin1'));
    expect(x.startsWith('<x:xmpmeta')).toBe(true);
    expect(x.endsWith('</x:xmpmeta>')).toBe(true);
  });
});

describe('analyzeFile — PDF alterato con revisioni incrementali', () => {
  test('software cambiato tra le revisioni → WARNING (blocca di default)', async () => {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const p = path.join(os.tmpdir(), `forensic-rev-${process.pid}.pdf`);
    fs.writeFileSync(p, '%PDF-1.4\n' + rev('ReportLab PDF Library', '20260910110000')
      + rev('Foxit PDF Editor 13\\0560', '20261002093000') + rev('iLovePDF', '20261118231500'), 'latin1');
    try {
      const r = await analyzeFile(p, 'application/pdf');
      expect(r.status).toBe('WARNING');
      expect(r.report.revisions).toBe(3);
      expect(r.report.revisionHistory).toHaveLength(3);
      expect(r.report.findings.map(f => f.code)).toEqual(expect.arrayContaining(['producer_changed', 'edited_with_pdf_editor']));
      expect(isForensicCleared(r.status)).toBe(false);
    } finally { fs.unlinkSync(p); }
  });
});

describe('structureFinding (PDF non conforme in modalità strict)', () => {
  test('nessun avviso di struttura → null', async () => {
    const { structureFinding } = await import('../../src/services/forensic/forensicService.js');
    expect(structureFinding(null)).toBeNull();
    expect(structureFinding({ status: 'UNSIGNED', signed: false })).toBeNull();
  });
  test('PDF non firmato → info (non blocca)', async () => {
    const { structureFinding } = await import('../../src/services/forensic/forensicService.js');
    const f = structureFinding({ status: 'UNSIGNED', signed: false, structureWarning: 'XRef stream objects must not be clobbered in strict mode.' });
    expect(f).toMatchObject({ code: 'pdf_structure_anomaly', severity: 'info' });
    expect(computeForensicStatus([f]).status).toBe('CLEAN');
  });
  test('PDF firmato → warning (blocca di default)', async () => {
    const { structureFinding } = await import('../../src/services/forensic/forensicService.js');
    const f = structureFinding({ status: 'VALID_SIGNATURE', signed: true, structureWarning: 'x' });
    expect(f).toMatchObject({ code: 'pdf_structure_anomaly', severity: 'warning' });
    expect(computeForensicStatus([f]).status).toBe('WARNING');
  });
});
