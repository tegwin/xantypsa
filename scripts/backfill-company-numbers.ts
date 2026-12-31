/**
 * Give every existing company a number.
 *
 * Run once after the companyNumber column is added. Safe to run again: a
 * company that already has a number keeps it.
 */
import { PrismaClient } from '@prisma/client';
import { backfillCompanyNumbers } from '../src/lib/companyNumber';

async function main() {
  const prisma = new PrismaClient();
  try {
    const tenants = await prisma.tenant.findMany({ select: { id: true, name: true } });
    for (const tenant of tenants) {
      const changed = await backfillCompanyNumbers(prisma, tenant.id);
      console.log(`${tenant.name}: numbered ${changed} companies`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main();
