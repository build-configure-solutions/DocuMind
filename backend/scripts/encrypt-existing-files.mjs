/**
 * Backfill cifratura a riposo — cifra i file plaintext già presenti in UPLOAD_DIR (backend
 * 'local'). Idempotente: salta i file già cifrati (riconosciuti dal magic header).
 *
 * Uso:
 *   STORAGE_ENCRYPTION_KEY=<base64-32B> node scripts/encrypt-existing-files.mjs [--dry-run] [--dir <path>]
 *
 * Non richiede STORAGE_ENCRYPTION_ENABLED: si può pre-cifrare l'archivio e POI attivare la
 * feature. Per i backend remoti (azure/s3) la migrazione è separata (download/encrypt/reupload).
 *
 * ⚠️ Esegui un BACKUP prima. Perdere la KEK = perdere i file. Ferma i worker durante il backfill.
 */
import fs from 'fs';
import path from 'path';
import { encryptBuffer, isEncrypted, getKEK } from '../src/services/storage/fileCrypto.js';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const dirIdx = args.indexOf('--dir');
const UPLOAD_DIR = path.resolve(
  dirIdx >= 0 ? args[dirIdx + 1] : (process.env.UPLOAD_DIR || '/app/uploads'),
);

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(full);
    else yield full;
  }
}

function main() {
  getKEK(); // valida la chiave o lancia
  if (!fs.existsSync(UPLOAD_DIR)) {
    console.error(`Directory non trovata: ${UPLOAD_DIR}`);
    process.exit(1);
  }
  console.log(`Backfill cifratura su ${UPLOAD_DIR}${dryRun ? ' (DRY-RUN)' : ''}`);

  let encrypted = 0, skipped = 0, failed = 0;
  for (const file of walk(UPLOAD_DIR)) {
    try {
      const head = Buffer.alloc(5);
      const fd = fs.openSync(file, 'r');
      const read = fs.readSync(fd, head, 0, 5, 0);
      fs.closeSync(fd);
      if (read >= 5 && isEncrypted(head)) { skipped++; continue; }

      if (dryRun) { console.log(`  [would encrypt] ${file}`); encrypted++; continue; }

      const buf = fs.readFileSync(file);
      const tmp = `${file}.enc.tmp`;
      fs.writeFileSync(tmp, encryptBuffer(buf));
      fs.renameSync(tmp, file);
      encrypted++;
    } catch (err) {
      failed++;
      console.error(`  [errore] ${file}: ${err.message}`);
    }
  }

  console.log(`\nFatto. Cifrati: ${encrypted}, già cifrati (saltati): ${skipped}, errori: ${failed}`);
  if (failed) process.exit(1);
}

main();
