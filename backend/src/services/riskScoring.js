/**
 * riskScoring.js — scoring del rischio per il Registro Rischi (GRC-lite, NIS2 N+3).
 *
 * Matrice 4×4: score = probabilità × impatto (1..16, scale 1-4). Banding → livello.
 * I prodotti possibili sono {1,2,3,4,6,8,9,12,16}; le soglie coprono anche i valori non
 * raggiungibili per robustezza.
 */
export const RISK_LEVELS = ['BASSO', 'MEDIO', 'ALTO', 'CRITICO'];

function clamp14(n) {
  const v = Math.round(Number(n));
  if (!Number.isFinite(v)) return 1;
  return Math.min(4, Math.max(1, v));
}

/** @returns {{score:number, level:string}} */
export function riskLevel(probability, impact) {
  const score = clamp14(probability) * clamp14(impact);
  let level;
  if (score <= 3) level = 'BASSO';
  else if (score <= 6) level = 'MEDIO';
  else if (score <= 9) level = 'ALTO';
  else level = 'CRITICO';
  return { score, level };
}

/** Arricchisce una RiskEntry con i livelli inerente e (se presente) residuo. */
export function enrichRisk(r) {
  if (!r) return r;
  const inherent = riskLevel(r.probability, r.impact);
  const hasResidual = r.resProbability != null && r.resImpact != null;
  const residual = hasResidual ? riskLevel(r.resProbability, r.resImpact) : null;
  return {
    ...r,
    inherentScore: inherent.score,
    inherentLevel: inherent.level,
    residualScore: residual ? residual.score : null,
    residualLevel: residual ? residual.level : null,
  };
}
