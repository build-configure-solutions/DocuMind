/**
 * Test della logica di scope/RBAC documenti del redesign 4.0 (Fase 1/4/5). Unit, no DB.
 * Copre: filtro banco (buildDocumentWhere), RBAC own-uploads (canManageDoc),
 * export su scope (buildExportBaseWhere), policy documenti + retention Cestino.
 */
import {
  ALLOWED_SORT_FIELDS, ALLOWED_SORT_DIRS, DEFAULT_DOCUMENTS_POLICY,
  buildDocumentWhere, canManageDoc, buildExportBaseWhere,
  mergeDocumentsPolicy, applyDocumentsPolicyUpdate,
} from '../../src/services/documentScope.js';

const ADMIN = { userId: 'a1', role: 'ADMIN' };
const REVIEWER = { userId: 'r1', role: 'REVIEWER' };
const USER = { userId: 'u1', role: 'USER', canViewAllDocuments: false };
const USER_ALL = { userId: 'u2', role: 'USER', canViewAllDocuments: true };
const AUDITOR = { userId: 'x1', role: 'AUDITOR' };

const OWN = { id: 'd1', uploadedById: 'u1' };
const OTHER = { id: 'd2', uploadedById: 'someone-else' };

describe('documentScope — whitelist ordinamento banco', () => {
  test('campi e direzioni ammessi', () => {
    expect(ALLOWED_SORT_FIELDS.has('createdAt')).toBe(true);
    expect(ALLOWED_SORT_FIELDS.has('finalCategory')).toBe(true);
    expect(ALLOWED_SORT_FIELDS.has('rawText')).toBe(false);
    expect(ALLOWED_SORT_DIRS.has('asc')).toBe(true);
    expect(ALLOWED_SORT_DIRS.has('DROP')).toBe(false);
  });
});

describe('documentScope — buildDocumentWhere (filtro banco)', () => {
  test('query vuota per ADMIN → nessun vincolo', () => {
    expect(buildDocumentWhere({}, ADMIN)).toEqual({});
  });

  test('USER senza canViewAllDocuments vede solo i propri upload', () => {
    expect(buildDocumentWhere({}, USER)).toEqual({ uploadedById: 'u1' });
  });

  test('USER con canViewAllDocuments non è ristretto', () => {
    expect(buildDocumentWhere({}, USER_ALL).uploadedById).toBeUndefined();
  });

  test('facce d\'ambito: progetto/dipartimento/fascicolo/area/tipologia/revisione', () => {
    const w = buildDocumentWhere({
      dipartimentoId: 'dip', progettoId: 'prj', fascicoloId: 'fas', areaId: 'area',
      category: 'durc', reviewStatus: 'APPROVED', status: 'COMPLETED', templateId: 'tpl',
    }, ADMIN);
    expect(w).toMatchObject({
      dipartimentoId: 'dip', progettoId: 'prj', fascicoloId: 'fas', areaId: 'area',
      finalCategory: 'durc', reviewStatus: 'APPROVED', status: 'COMPLETED', templateId: 'tpl',
    });
  });

  test('Spazio aperto (unassigned) azzera dipartimento e progetto', () => {
    const w = buildDocumentWhere({ unassigned: 'true', progettoId: 'prj' }, ADMIN);
    expect(w.dipartimentoId).toBeNull();
    expect(w.progettoId).toBeNull();
  });

  test('ricerca su nome, categoria e testo, case-insensitive', () => {
    const w = buildDocumentWhere({ search: 'fattura' }, ADMIN);
    expect(w.OR).toHaveLength(3);
    for (const clause of w.OR) {
      const [cond] = Object.values(clause);
      expect(cond).toEqual({ contains: 'fattura', mode: 'insensitive' });
    }
  });

  test('intervallo date: dateTo incluso fino a fine giornata', () => {
    const w = buildDocumentWhere({ dateFrom: '2026-01-01', dateTo: '2026-01-31' }, ADMIN);
    expect(w.createdAt.gte).toEqual(new Date('2026-01-01'));
    const to = w.createdAt.lte;
    expect([to.getHours(), to.getMinutes(), to.getSeconds(), to.getMilliseconds()]).toEqual([23, 59, 59, 999]);
  });

  test('includeDeleted solo per ADMIN', () => {
    expect('deletedAt' in buildDocumentWhere({ includeDeleted: 'true' }, ADMIN)).toBe(true);
    expect('deletedAt' in buildDocumentWhere({ includeDeleted: 'true' }, REVIEWER)).toBe(false);
    expect('deletedAt' in buildDocumentWhere({ includeDeleted: 'true' }, USER)).toBe(false);
  });
});

describe('documentScope — canManageDoc (RBAC own-uploads)', () => {
  test.each([
    ['ADMIN', ADMIN],
    ['REVIEWER', REVIEWER],
  ])('%s gestisce ed elimina qualsiasi documento', (_label, user) => {
    for (const doc of [OWN, OTHER]) {
      expect(canManageDoc(user, doc, DEFAULT_DOCUMENTS_POLICY)).toBe(true);
      expect(canManageDoc(user, doc, DEFAULT_DOCUMENTS_POLICY, 'delete')).toBe(true);
    }
  });

  test('USER gestisce ed elimina (soft) i propri upload con la policy di default', () => {
    expect(canManageDoc(USER, OWN, DEFAULT_DOCUMENTS_POLICY)).toBe(true);
    expect(canManageDoc(USER, OWN, DEFAULT_DOCUMENTS_POLICY, 'delete')).toBe(true);
  });

  test('USER non tocca i documenti altrui, nemmeno con canViewAllDocuments', () => {
    expect(canManageDoc(USER, OTHER, DEFAULT_DOCUMENTS_POLICY)).toBe(false);
    expect(canManageDoc(USER, OTHER, DEFAULT_DOCUMENTS_POLICY, 'delete')).toBe(false);
    expect(canManageDoc(USER_ALL, OTHER, DEFAULT_DOCUMENTS_POLICY)).toBe(false);
  });

  test('policy userCanDeleteOwn=false blocca solo l\'eliminazione', () => {
    const policy = { ...DEFAULT_DOCUMENTS_POLICY, userCanDeleteOwn: false };
    expect(canManageDoc(USER, OWN, policy, 'delete')).toBe(false);
    expect(canManageDoc(USER, OWN, policy, 'manage')).toBe(true);
  });

  test('policy userCanManageOwn=false blocca solo la gestione', () => {
    const policy = { ...DEFAULT_DOCUMENTS_POLICY, userCanManageOwn: false };
    expect(canManageDoc(USER, OWN, policy, 'manage')).toBe(false);
    expect(canManageDoc(USER, OWN, policy, 'delete')).toBe(true);
  });

  test('policy assente → default permissivo sui propri upload', () => {
    expect(canManageDoc(USER, OWN, null)).toBe(true);
    expect(canManageDoc(USER, OWN, undefined, 'delete')).toBe(true);
  });

  test('altri ruoli, utente o documento mancanti → negato', () => {
    expect(canManageDoc(AUDITOR, { id: 'd', uploadedById: 'x1' }, DEFAULT_DOCUMENTS_POLICY)).toBe(false);
    expect(canManageDoc(null, OWN, DEFAULT_DOCUMENTS_POLICY)).toBe(false);
    expect(canManageDoc(USER, null, DEFAULT_DOCUMENTS_POLICY)).toBe(false);
  });
});

describe('documentScope — buildExportBaseWhere (export su scope, Fase 4)', () => {
  test('default: solo COMPLETED, APPROVED, non eliminati — nessun progetto obbligatorio', () => {
    expect(buildExportBaseWhere({}, ADMIN)).toEqual({ deletedAt: null, status: 'COMPLETED', reviewStatus: 'APPROVED' });
  });

  test('reviewStatus=ALL rimuove il vincolo, un valore esplicito lo sostituisce', () => {
    expect(buildExportBaseWhere({ reviewStatus: 'ALL' }, ADMIN).reviewStatus).toBeUndefined();
    expect(buildExportBaseWhere({ reviewStatus: 'UNDER_REVIEW' }, ADMIN).reviewStatus).toBe('UNDER_REVIEW');
  });

  test('tipologia: una categoria → uguaglianza, più categorie (CSV o array) → in', () => {
    expect(buildExportBaseWhere({ category: 'durc' }, ADMIN).finalCategory).toBe('durc');
    expect(buildExportBaseWhere({ category: 'durc, dgue ,' }, ADMIN).finalCategory).toEqual({ in: ['durc', 'dgue'] });
    expect(buildExportBaseWhere({ category: ['a', 'b'] }, ADMIN).finalCategory).toEqual({ in: ['a', 'b'] });
    expect(buildExportBaseWhere({ category: '' }, ADMIN).finalCategory).toBeUndefined();
  });

  test('selezione dal banco: ids CSV o array', () => {
    expect(buildExportBaseWhere({ ids: 'x,y' }, ADMIN).id).toEqual({ in: ['x', 'y'] });
    expect(buildExportBaseWhere({ ids: ['z'] }, ADMIN).id).toEqual({ in: ['z'] });
    expect(buildExportBaseWhere({ ids: [] }, ADMIN).id).toBeUndefined();
  });

  test('facce catalogo e Spazio aperto (booleano o stringa)', () => {
    expect(buildExportBaseWhere({ progettoId: 'p', dipartimentoId: 'd', fascicoloId: 'f', areaId: 'a' }, ADMIN))
      .toMatchObject({ progettoId: 'p', dipartimentoId: 'd', fascicoloId: 'f', areaId: 'a' });
    for (const unassigned of [true, 'true']) {
      const w = buildExportBaseWhere({ unassigned, progettoId: 'p' }, ADMIN);
      expect(w.progettoId).toBeNull();
      expect(w.dipartimentoId).toBeNull();
    }
  });

  test('RBAC coerente col banco: USER ristretto ai propri upload', () => {
    expect(buildExportBaseWhere({}, USER).uploadedById).toBe('u1');
    expect(buildExportBaseWhere({}, USER_ALL).uploadedById).toBeUndefined();
    expect(buildExportBaseWhere({}, REVIEWER).uploadedById).toBeUndefined();
    expect(buildExportBaseWhere({}, undefined).uploadedById).toBeUndefined();
  });
});

describe('documentScope — policy documenti e retention Cestino', () => {
  test('mergeDocumentsPolicy: default permissivi se assente o non valida', () => {
    for (const stored of [null, undefined, 'x', 42, ['a']]) {
      expect(mergeDocumentsPolicy(stored)).toEqual(DEFAULT_DOCUMENTS_POLICY);
    }
  });

  test('mergeDocumentsPolicy: i valori salvati prevalgono sui default', () => {
    expect(mergeDocumentsPolicy({ userCanDeleteOwn: false, trashRetentionDays: 30 }))
      .toEqual({ userCanManageOwn: true, userCanDeleteOwn: false, trashRetentionDays: 30 });
  });

  test('mergeDocumentsPolicy non muta i default', () => {
    const p = mergeDocumentsPolicy(null);
    p.userCanManageOwn = false;
    expect(DEFAULT_DOCUMENTS_POLICY.userCanManageOwn).toBe(true);
  });

  test('applyDocumentsPolicyUpdate: accetta solo booleani per i flag', () => {
    const cur = { userCanManageOwn: true, userCanDeleteOwn: true };
    expect(applyDocumentsPolicyUpdate(cur, { userCanDeleteOwn: false }).userCanDeleteOwn).toBe(false);
    expect(applyDocumentsPolicyUpdate(cur, { userCanDeleteOwn: 'false' }).userCanDeleteOwn).toBe(true);
    expect(applyDocumentsPolicyUpdate(cur, { userCanManageOwn: 0 }).userCanManageOwn).toBe(true);
  });

  test.each([
    ['30', 30],
    [0, 0],
    [-5, null],
    ['abc', null],
    [null, null],
  ])('applyDocumentsPolicyUpdate: trashRetentionDays %p → %p', (input, expected) => {
    expect(applyDocumentsPolicyUpdate({}, { trashRetentionDays: input }).trashRetentionDays).toBe(expected);
  });

  test('applyDocumentsPolicyUpdate: campi non inviati restano invariati, input non mutato', () => {
    const cur = { userCanManageOwn: false, trashRetentionDays: 7, other: 'keep' };
    const out = applyDocumentsPolicyUpdate(cur, {});
    expect(out).toEqual(cur);
    expect(out).not.toBe(cur);
    expect(applyDocumentsPolicyUpdate(undefined)).toEqual({});
  });
});
