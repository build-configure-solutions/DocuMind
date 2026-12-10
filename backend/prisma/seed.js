import { PrismaClient as SystemClient } from '@prisma/client/system/index.js';
import bcrypt from 'bcryptjs';

const systemPrisma = new SystemClient();

// Seed idempotente: usa upsert — sicuro da eseguire più volte.
// Eseguire UNA SOLA VOLTA per nuovo ambiente:
//   docker compose run --rm --profile init init
async function main() {
  console.log('Seeding System DB...');

  // SuperAdmin con CAMBIO PASSWORD OBBLIGATORIO al primo login (allineato all'on-prem).
  // NB: su un admin già esistente l'upsert non tocca lo stato (update: {}) per rispettare
  // un'eventuale password già cambiata → per ripartire pulito usa `down -v` + re-init.
  const hashed = await bcrypt.hash('admin123', 10);
  await systemPrisma.superAdmin.upsert({
    where: { username: 'admin' },
    update: {},
    create: {
      username: 'admin',
      passwordHash: hashed,
      mustChangePassword: true,
    },
  });
  console.log('SuperAdmin "admin" pronto — cambio password obbligatorio al primo login.');

  // Nessun tenant operativo creato di default: i tenant si creano dal pannello SuperAdmin
  // (così si testa il flusso reale di provisioning e l'ambiente parte pulito, come on-prem).

  console.log('Seed completato.');
  console.log('\nCredenziali iniziali:');
  console.log('  SuperAdmin → admin / admin123  (verrà richiesto il cambio al primo login)');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await systemPrisma.$disconnect();
  });
