import crypto from 'crypto';
import fs from 'fs';
import { AsyncResource } from 'async_hooks';

/**
 * Compute SHA-256 hash of a file for duplicate detection
 */
export function computeFileHash(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    
    // Bind resolve and reject to preserve AsyncLocalStorage context across stream events
    const boundResolve = AsyncResource.bind(resolve);
    const boundReject = AsyncResource.bind(reject);

    stream.on('data', (data) => hash.update(data));
    stream.on('end', () => boundResolve(hash.digest('hex')));
    stream.on('error', boundReject);
  });
}
