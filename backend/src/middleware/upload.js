import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { mkdirSync } from 'fs';

// Sempre assoluto: evita problemi di cwd diverso tra ambienti (Docker, Azure, dev locale)
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || '/app/uploads');
mkdirSync(UPLOAD_DIR, { recursive: true }); // crea la dir se non esiste
const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50MB
// Max file per singola richiesta di upload. Il frontend spezza le selezioni grandi
// in lotti più piccoli, quindi questo è il tetto per-richiesta (non per selezione).
const MAX_UPLOAD_FILES = parseInt(process.env.MAX_UPLOAD_FILES) || 50;

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/tiff',
  'image/bmp',
  'image/webp',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  // #6: fogli di calcolo (testo letto dalle celle, nessun OCR)
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.ms-excel.sheet.macroEnabled.12', // .xlsm
  'application/vnd.ms-excel', // .xls
  // Firma digitale CAdES (.p7m) — i browser usano mimetype variabili/incoerenti
  'application/pkcs7-mime',
  'application/x-pkcs7-mime',
];

// Estensioni ammesse a prescindere dal mimetype (.p7m arriva spesso come octet-stream;
// gli Excel a volte come application/octet-stream o zip)
const ALLOWED_EXTENSIONS = ['.p7m', '.xlsx', '.xlsm', '.xls'];

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `${uuidv4()}${ext}`;
    cb(null, uniqueName);
  },
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) || ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    const err = new Error(`Tipo di file non ammesso (${file.mimetype}). Tipi ammessi: ${ALLOWED_MIME_TYPES.join(', ')}`);
    err.statusCode = 400;
    err.name = 'UnsupportedFileType';
    cb(err, false);
  }
};

export const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: MAX_UPLOAD_FILES,
  },
});

export { UPLOAD_DIR, ALLOWED_MIME_TYPES, MAX_UPLOAD_FILES };
