import jwt from 'jsonwebtoken';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { getLogger } from '../config/logger.js';
import { systemPrisma } from '../config/database.js';

const log = getLogger('licenseValidator');
let dirName = process.cwd();
try {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    dirName = path.dirname(fileURLToPath(import.meta.url));
  } else if (typeof __dirname !== 'undefined') {
    dirName = __dirname;
  }
} catch (e) {}

/**
 * Il controllo di licenza è attivo SOLO nelle build commerciali on-prem, che impostano sia
 * ON_PREMISE_MODE=true sia LICENSE_ENFORCEMENT=true (Dockerfile.onprem). Di default — e nella
 * versione open source — è spento: nessun limite su enti e documenti.
 */
export function isLicenseEnforced(env = process.env) {
  return env.ON_PREMISE_MODE === 'true' && env.LICENSE_ENFORCEMENT === 'true';
}

// Load public key once at startup if license enforcement is on
let publicKey = null;
if (isLicenseEnforced()) {
  try {
    const pubKeyPath = path.join(dirName, '..', 'config', 'public.pem');
    if (fs.existsSync(pubKeyPath)) {
      publicKey = fs.readFileSync(pubKeyPath, 'utf-8');
      log.info('License public key loaded successfully.');
    } else {
      log.warn('ON_PREMISE_MODE is true, but public.pem was not found in config/.');
    }
  } catch (err) {
    log.error({ err }, 'Error loading public.pem');
  }
}

// In-memory cache for the license validation result to avoid DB hits on every request
// We cache the validation status for 5 minutes.
let cachedLicenseStatus = null;
let lastCheckTime = 0;
const CACHE_TTL = 5 * 60 * 1000;

/**
 * Validates the license stored in SystemSettings.
 * Returns an object: { valid: boolean, payload?: object, error?: string }
 */
export async function validateLicense() {
  if (!publicKey) {
    return { valid: false, error: 'Public key missing on server' };
  }

  try {
    const settings = await systemPrisma.systemSettings.findUnique({
      where: { key: 'LICENSE_KEY' }
    });

    if (!settings || !settings.value || typeof settings.value !== 'string') {
      return { valid: false, error: 'No license key found in database' };
    }

    const token = settings.value;

    // Verify JWT
    const decoded = jwt.verify(token, publicKey, { algorithms: ['RS256'] });
    return { valid: true, payload: decoded };
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return { valid: false, error: 'License expired' };
    } else {
      return { valid: false, error: 'Invalid license signature or format' };
    }
  }
}

/**
 * Express middleware to enforce license check for all routes.
* Skips check unless license enforcement is on (see isLicenseEnforced).
 * Excludes /api/health and SuperAdmin license routes.
 */
export async function licenseEnforcer(req, res, next) {
  // 1. Bypass completely if license enforcement is off (default, open source)
  if (!isLicenseEnforced()) {
    return next();
  }

  // 2. Allow health checks, auth endpoints and all superadmin routes
  const path = req.path;
  if (
    path.startsWith('/api/health') ||
    path.startsWith('/api/branding') ||
    path.startsWith('/api/auth/') ||
    path.startsWith('/api/superadmin/')
  ) {
    return next();
  }

  // 3. Check cache
  const now = Date.now();
  if (cachedLicenseStatus && (now - lastCheckTime < CACHE_TTL)) {
    if (!cachedLicenseStatus.valid) {
      return res.status(403).json({
        error: 'LICENSE_EXPIRED',
        message: cachedLicenseStatus.error
      });
    }
    // Inject decoded license info into req if needed (e.g. for quota checking later)
    req.license = cachedLicenseStatus.payload;
    return next();
  }

  // 4. Validate against DB
  const result = await validateLicense();
  
  // Update cache
  cachedLicenseStatus = result;
  lastCheckTime = now;

  if (!result.valid) {
    return res.status(403).json({
      error: 'LICENSE_EXPIRED',
      message: result.error
    });
  }

  req.license = result.payload;
  next();
}

/**
 * Helper to force a cache refresh when the superadmin uploads a new license
 */
export function invalidateLicenseCache() {
  cachedLicenseStatus = null;
  lastCheckTime = 0;
}
