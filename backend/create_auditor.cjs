const { PrismaClient } = require('@prisma/client/system/index.js');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const users = await prisma.superAdmin.findMany();
  console.log('Current users:', users);

  const existing = await prisma.superAdmin.findFirst({ where: { role: 'SUPER_AUDITOR' } });
  if (existing) {
    console.log('SUPER_AUDITOR already exists:', existing.username);
    return;
  }

  const hashed = await bcrypt.hash('auditor123', 10);
  const user = await prisma.superAdmin.create({
    data: {
      username: 'auditor',
      passwordHash: hashed,
      role: 'SUPER_AUDITOR'
    }
  });
  console.log('SUPER_AUDITOR created:', user.username);
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
