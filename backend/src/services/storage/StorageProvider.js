/**
 * StorageProvider — interfaccia astratta del backend di storage documenti (Fase 4).
 *
 * Tre implementazioni: LocalProvider (filesystem UPLOAD_DIR), AzureProvider (Blob),
 * S3Provider (MinIO / AWS S3). La factory in ./index.js sceglie il backend attivo da
 * STORAGE_BACKEND e applica l'override per-tenant (meta.storageBackend === 'local').
 *
 * Concetto di "ref": stringa opaca che identifica l'oggetto nello storage del provider.
 *  - local : null  (la verità è document.filePath sul disco condiviso)
 *  - azure : URL completo del blob (così com'è oggi in document.blobUrl)
 *  - s3    : "s3://bucket/key"
 * Ogni provider sa interpretare SOLO le proprie ref.
 *
 * I metodi che ricevono `doc` usano { filePath, blobUrl, originalName } del Document.
 */
export class StorageProvider {
  /** Nome del backend ('local' | 'azure' | 's3'). */
  get name() { return 'abstract'; }

  /** true se il backend è remoto/condiviso (azure, s3); false per local. */
  get isRemote() { return false; }

  /** true se il provider è pronto all'uso (credenziali/connessione presenti). */
  get isConfigured() { return false; }

  /** Nome contenitore/bucket, per messaggi diagnostici (può essere null). */
  get containerName() { return null; }

  /** BL-001: rilegge la config da process.env e ricostruisce i client interni. */
  reinit() {}

  /** Idempotente: crea il contenitore/bucket se manca. No-op per local. */
  async initialize() {}

  /**
   * Carica un file locale nello storage e restituisce la ref (o null per local).
   * @param {string} localFilePath
   * @param {string} originalFilename
   * @param {string} [folder='input']
   * @returns {Promise<string|null>}
   */
  async uploadFile(_localFilePath, _originalFilename, _folder = 'input') {
    throw new Error(`${this.name}.uploadFile non implementato`);
  }

  /**
   * Carica contenuto (Buffer|string) sotto una key/percorso logico → ref.
   * @param {string} key
   * @param {Buffer|string} content
   * @param {string} [contentType='application/json']
   * @returns {Promise<string|null>}
   */
  async uploadBuffer(_key, _content, _contentType = 'application/json') {
    throw new Error(`${this.name}.uploadBuffer non implementato`);
  }

  /**
   * Stream di lettura del file di un documento, o null se non recuperabile da
   * questo provider (il chiamante può fare fallback sul filesystem locale).
   * @param {{blobUrl?:string, filePath?:string}} doc
   * @returns {Promise<NodeJS.ReadableStream|null>}
   */
  async getStream(_doc) {
    throw new Error(`${this.name}.getStream non implementato`);
  }

  /**
   * Garantisce la presenza del file su disco locale (per OCR/Tesseract che leggono
   * un path). Fast-path: se document.filePath esiste già localmente lo riusa senza
   * scaricare (caso single-host con volume condiviso → comportamento storico).
   * @param {{blobUrl?:string, filePath?:string, originalName?:string}} doc
   * @returns {Promise<{path:string, cleanup:()=>void}>}
   */
  async ensureLocal(_doc) {
    throw new Error(`${this.name}.ensureLocal non implementato`);
  }

  /**
   * Scarica una ref in un percorso locale specifico (usato dal folderWatcher).
   * @param {string} ref
   * @param {string} destPath
   */
  async downloadToFile(_ref, _destPath) {
    throw new Error(`${this.name}.downloadToFile non implementato`);
  }

  /**
   * Elenca le ref sotto un prefisso (folderWatcher in modalità remota).
   * @param {string} [prefix='']
   * @returns {Promise<string[]>}
   */
  async list(_prefix = '') { return []; }

  /**
   * Elimina un oggetto data la sua ref (URL, key o blobName a seconda del provider).
   * @param {string} ref
   */
  async delete(_ref) {
    throw new Error(`${this.name}.delete non implementato`);
  }

  /**
   * Controllo di raggiungibilità per il test-connection in Impostazioni.
   * @returns {Promise<{ok:boolean, detail:string}>}
   */
  async health() { return { ok: false, detail: 'non configurato' }; }
}
