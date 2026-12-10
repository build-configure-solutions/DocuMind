/**
 * Test di resolveWatchFolder: il watcher gira in un container e vede solo le cartelle montate.
 * Progetto "unit": le radici puntano a cartelle temporanee.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { resolveWatchFolder, isUsableWatchFolder, WatchPathError } from '../../src/utils/watchPath.js';

let root;
let env;
const SUB = 'Ente_Esempio/Ufficio_gare/Lotto_1/fascicolo';

beforeAll(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'watchroot-'));
  fs.mkdirSync(path.join(root, SUB), { recursive: true });
  fs.writeFileSync(path.join(root, 'file.txt'), 'x');
  env = { WATCH_ROOTS: root, WATCH_HOST_ROOT: 'D:/Watch' };
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe('resolveWatchFolder', () => {
  test('percorso del container esistente → invariato', () => {
    expect(resolveWatchFolder(`${root}/${SUB}`, { env })).toBe(`${root}/${SUB}`);
  });

  test('percorso Windows sotto la radice montata → tradotto (anche con \\\\ e maiuscole diverse)', () => {
    expect(resolveWatchFolder(`D:/Watch/${SUB}`, { env })).toBe(`${root}/${SUB}`);
    expect(resolveWatchFolder(`d:\\watch\\${SUB.replace(/\//g, '\\')}`, { env })).toBe(`${root}/${SUB}`);
    expect(resolveWatchFolder('D:/Watch/', { env })).toBe(root);
  });

  test('percorso Windows fuori dalla radice → errore che indica la radice montata', () => {
    expect(() => resolveWatchFolder('E:/Altro/cartella', { env })).toThrow(/D:\/Watch/);
    expect(() => resolveWatchFolder('D:/WatchAltro/x', { env })).toThrow(WatchPathError);
  });

  test('percorso Windows senza WATCH_HOST_ROOT → errore che spiega WATCH_FOLDER_20', () => {
    expect(() => resolveWatchFolder('D:/Watch/x', { env: { WATCH_ROOTS: root } })).toThrow(/WATCH_FOLDER_20/);
  });

  test('relativo, fuori radice o con .. → errore', () => {
    expect(() => resolveWatchFolder('watch/x', { env })).toThrow(/assoluto/);
    expect(() => resolveWatchFolder('/etc', { env })).toThrow(/fuori/);
    expect(() => resolveWatchFolder(`${root}/../`, { env })).toThrow(/fuori/);
  });

  test('cartella inesistente o file → errore; mustExist:false accetta la cartella mancante', () => {
    expect(() => resolveWatchFolder(`${root}/non-esiste`, { env })).toThrow(/non esiste/);
    expect(() => resolveWatchFolder(`${root}/file.txt`, { env })).toThrow(/non è una cartella/);
    expect(resolveWatchFolder(`${root}/output`, { env, mustExist: false })).toBe(`${root}/output`);
  });

  test('isUsableWatchFolder', () => {
    expect(isUsableWatchFolder(`${root}/qualsiasi`, env)).toBe(true);
    expect(isUsableWatchFolder('D:/Watch/x', { WATCH_ROOTS: root })).toBe(false);
    expect(isUsableWatchFolder('/app/D:/Watch/x', env)).toBe(false);
  });
});
