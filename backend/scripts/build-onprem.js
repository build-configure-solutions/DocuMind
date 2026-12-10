import * as esbuild from 'esbuild';
import bytenode from 'bytenode';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(__dirname, '..', 'src');
const prismaDir = path.join(__dirname, '..', 'prisma');
const distDir = path.join(__dirname, '..', 'dist');

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir);
}

// External list condivisa fra entry point principale e seed-onprem.
// Pacchetti che NON vanno bundlati nel bytecode (caricati a runtime da node_modules).
const COMMON_EXTERNALS = [
  // ── Native deps & heavy modules ──
  '@prisma/client',
  'bcryptjs',
  'bullmq',
  'chokidar',
  'ioredis',
  'multer',
  'pg',
  'sharp',
  'socket.io',
  'tiktoken',
  'pdf-parse',
  'swagger-ui-express',
  'tesseract.js',
  // prom-client (SCALE-5a /metrics): carica i moduli default-metrics via require
  // dinamico → non bundlabile in bytecode, va caricato a runtime da node_modules.
  'prom-client',
  // ── Storage S3 / MinIO (Fase 4B): l'AWS SDK v3 usa require dinamici interni ──
  '@aws-sdk/client-s3',
  '@aws-sdk/lib-storage',
  // ── Socket.IO Redis adapter/emitter (Fase 2, real-time cross-processo) ──
  '@socket.io/redis-adapter',
  '@socket.io/redis-emitter',
  // ── SDK LLM: minify rompe class names + stream parsing ──
  '@anthropic-ai/sdk',
  'openai',
  // ── SDK Azure ──
  '@azure/ai-form-recognizer',
  '@azure/storage-blob',
  // ── Auth/Network ──
  'jsonwebtoken',
  'ldapjs',
  'nodemailer',
];

async function build() {
  console.log('🚀 Avvio build On-Premise con protezione V8 Bytecode...');

  // ─── 1A. Bundle SERVER entrypoint (src/index.js) ────────────────────────
  console.log('📦 Bundling del server (src/index.js) con esbuild...');
  await esbuild.build({
    entryPoints: [path.join(srcDir, 'index.js')],
    bundle: true,
    platform: 'node',
    target: 'node20',
    outfile: path.join(distDir, 'index.bundled.cjs'),
    format: 'cjs',
    minify: true,
    keepNames: true,
    external: COMMON_EXTERNALS,
  });

  // ─── 1B. Bundle SEED-ONPREM (prisma/seed-onprem.js) ─────────────────────
  // Include come dipendenza il bundle dei template starter (seed/starter-templates.data.js),
  // così i 21+ template vivono SOLO dentro il bytecode V8, mai in chiaro nell'immagine.
  console.log('📦 Bundling del seed-onprem (con starter templates inline) con esbuild...');
  const seedOnpremEntry = path.join(prismaDir, 'seed-onprem.js');
  if (!fs.existsSync(seedOnpremEntry)) {
    throw new Error(`Entry point seed-onprem non trovato: ${seedOnpremEntry}`);
  }

  // branding.default.js è gitignorato (generato dal vendor-tool, per-cliente): in un
  // clone pulito è assente e l'import dinamico in seed-onprem non sarebbe risolvibile
  // da esbuild. Se manca, crea il default null (nessun brand di pacchetto).
  const brandingDefaultFile = path.join(__dirname, '..', 'seed', 'branding.default.js');
  if (!fs.existsSync(brandingDefaultFile)) {
    fs.mkdirSync(path.dirname(brandingDefaultFile), { recursive: true });
    fs.writeFileSync(
      brandingDefaultFile,
      'export const BRANDING_DEFAULT = null;\nexport const BRANDING_DEFAULT_METADATA = { customer: null, generatedAt: null };\n',
      'utf-8'
    );
    console.log('   ℹ️  branding.default.js assente → creato default null.');
  }
  await esbuild.build({
    entryPoints: [seedOnpremEntry],
    bundle: true,
    platform: 'node',
    target: 'node20',
    outfile: path.join(distDir, 'seed-onprem.bundled.cjs'),
    format: 'cjs',
    minify: true,
    keepNames: true,
    external: COMMON_EXTERNALS,
  });

  // 2. Compila ENTRAMBI in V8 bytecode
  console.log('🔒 Compilazione in V8 Bytecode (.jsc)...');
  const indexBundle = path.join(distDir, 'index.bundled.cjs');
  const indexJsc    = path.join(distDir, 'index.jsc');
  bytenode.compileFile({ filename: indexBundle, output: indexJsc });
  console.log('   ✓ index.jsc');

  const seedBundle = path.join(distDir, 'seed-onprem.bundled.cjs');
  const seedJsc    = path.join(distDir, 'seed-onprem.jsc');
  bytenode.compileFile({ filename: seedBundle, output: seedJsc });
  console.log('   ✓ seed-onprem.jsc');

  // 3. Loader cjs per entrambi gli entry point
  console.log('📝 Creazione loader d\'ingresso...');
  fs.writeFileSync(
    path.join(distDir, 'loader.cjs'),
    `require('bytenode');\nrequire('./index.jsc');\n`
  );
  fs.writeFileSync(
    path.join(distDir, 'seed-onprem-loader.cjs'),
    `require('bytenode');\nrequire('./seed-onprem.jsc');\n`
  );

  // Copy skills directories to dist so they are available to SkillRegistry
  console.log('📁 Copia cartelle skills (.md files)...');
  const skillsSrc = path.join(srcDir, 'services', 'skills');
  const dirsToCopy = ['assistant', 'classify', 'extract', 'help', 'template', 'validate'];

  for (const dir of dirsToCopy) {
    const srcPath = path.join(skillsSrc, dir);
    const destPath = path.join(distDir, dir);
    if (!fs.existsSync(srcPath)) {
      // Fail loud: una skill directory mancante rompe silenziosamente l'estrazione/classificazione.
      throw new Error(`Skill directory mancante: ${srcPath}. Il build NON può continuare senza file .md.`);
    }
    fs.cpSync(srcPath, destPath, { recursive: true });
    const fileCount = fs.readdirSync(destPath).filter(f => f.endsWith('.md')).length;
    console.log(`   ✓ ${dir}/  →  ${fileCount} file .md copiati`);
  }

  // 4. Cleanup
  console.log('🧹 Pulizia file temporanei...');
  // fs.unlinkSync(bundlePath);

  console.log('✅ Build completata! I file protetti si trovano in /dist');
}

build().catch(err => {
  console.error('❌ Build fallita:', err);
  process.exit(1);
});
