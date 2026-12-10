import { systemPrisma } from './config/database.js';

async function main() {
  const logs = await systemPrisma.$queryRaw`SELECT step, status, "createdAt", details FROM "ProcessingLog" WHERE "documentId"='c6ebf5cb-6386-4e54-a4bd-aa51a1fdbc4a' ORDER BY "createdAt" DESC LIMIT 10`;
  console.log(logs);
  process.exit(0);
}

main();
