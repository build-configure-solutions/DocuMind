/**
 * Compat shim (Fase 4).
 *
 * `blobStorageService` è ora l'istanza condivisa di AzureProvider (vedi
 * ./storage/azureProvider.js). Conserva gli accessi storici Azure-specifici
 * (.isConfigured, .containerName, .containerClient, .reinit(), .uploadFile(),
 * .uploadBuffer()) usati dai punti di gestione-config (settings, superadmin,
 * systemConfig).
 *
 * Il PATH DATI dei documenti (upload / download / OCR / folderWatcher) NON usa più
 * questo shim: passa per l'astrazione `getStorageProvider()` in ./storage/, così da
 * supportare local / Azure / S3-MinIO in modo uniforme.
 */
import { azureSingleton } from './storage/index.js';
import { AzureProvider } from './storage/azureProvider.js';

export const blobStorageService = azureSingleton();

// Alias storico della classe (compat con eventuali import della classe).
export { AzureProvider as BlobStorageService };

// Crea il container se serve (no-op quando Azure non è configurato).
blobStorageService.initialize();
