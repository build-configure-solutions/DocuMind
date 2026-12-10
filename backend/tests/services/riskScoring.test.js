/**
 * Test dello scoring del Registro Rischi (matrice 4×4). Unit, no DB.
 */
import { riskLevel, enrichRisk, RISK_LEVELS } from '../../src/services/riskScoring.js';

describe('riskScoring — riskLevel (matrice 4×4)', () => {
  test.each([
    [1, 1, 1, 'BASSO'],
    [1, 3, 3, 'BASSO'],
    [2, 2, 4, 'MEDIO'],
    [2, 3, 6, 'MEDIO'],
    [2, 4, 8, 'ALTO'],
    [3, 3, 9, 'ALTO'],
    [3, 4, 12, 'CRITICO'],
    [4, 4, 16, 'CRITICO'],
  ])('p=%i i=%i → score %i, %s', (p, i, score, level) => {
    expect(riskLevel(p, i)).toEqual({ score, level });
  });

  test('clamp di valori fuori scala (0..>4) a 1..4', () => {
    expect(riskLevel(0, 9)).toEqual({ score: 4, level: 'MEDIO' }); // 1×4
    expect(riskLevel(-2, 2)).toEqual({ score: 2, level: 'BASSO' }); // 1×2
  });

  test('RISK_LEVELS coerente', () => {
    expect(RISK_LEVELS).toEqual(['BASSO', 'MEDIO', 'ALTO', 'CRITICO']);
  });
});

describe('riskScoring — enrichRisk', () => {
  test('calcola inerente; residuo presente se prob+impatto residui valorizzati', () => {
    const e = enrichRisk({ probability: 4, impact: 4, resProbability: 2, resImpact: 2 });
    expect(e.inherentLevel).toBe('CRITICO');
    expect(e.inherentScore).toBe(16);
    expect(e.residualLevel).toBe('MEDIO');
    expect(e.residualScore).toBe(4);
  });

  test('residuo null se mancano i valori residui', () => {
    const e = enrichRisk({ probability: 3, impact: 3 });
    expect(e.inherentLevel).toBe('ALTO');
    expect(e.residualLevel).toBeNull();
    expect(e.residualScore).toBeNull();
  });

  test('enrichRisk preserva i campi originali', () => {
    const e = enrichRisk({ id: 'x', title: 'T', probability: 1, impact: 1 });
    expect(e.id).toBe('x');
    expect(e.title).toBe('T');
  });
});
