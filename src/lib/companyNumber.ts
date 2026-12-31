// ============================================================
// Numbering companies
// ============================================================
// Companies had no number at all, so there was nothing to quote on the phone
// and nothing that said which record was the MSP's own. They are numbered per
// tenant now: the MSP's own organisation is 0, everything else counts from 1.

import type { PrismaClient } from '@prisma/client';

/** The MSP's own organisation always holds this. */
export const OWN_COMPANY_NUMBER = 0;

/**
 * Is this the MSP's own organisation?
 *
 * It is the system company that is not the catch-all. There is no flag of its
 * own for it, so every place that needs to know asks this rather than
 * repeating the condition and getting it subtly wrong.
 */
export function isOwnCompany(company: { isSystem?: boolean; isCatchAll?: boolean } | null | undefined): boolean {
  return !!company?.isSystem && !company?.isCatchAll;
}

/**
 * The next number for a new company in this tenant.
 *
 * Counts on from the highest in use and never returns 0, which belongs to the
 * MSP's own organisation and to nothing else.
 */
export async function nextCompanyNumber(prisma: PrismaClient | any, tenantId: string): Promise<number> {
  const highest = await prisma.company.findFirst({
    where: { tenantId },
    orderBy: { companyNumber: 'desc' },
    select: { companyNumber: true },
  });
  return Math.max(1, (highest?.companyNumber ?? 0) + 1);
}

/**
 * Give every company in a tenant a number, leaving the ones that have one.
 *
 * Oldest first, so the order people already know is the order they are
 * numbered in. The MSP's own organisation takes 0 whatever its age.
 */
export async function backfillCompanyNumbers(prisma: PrismaClient | any, tenantId: string): Promise<number> {
  const companies = await prisma.company.findMany({
    where: { tenantId },
    orderBy: { createdAt: 'asc' },
    select: { id: true, isSystem: true, isCatchAll: true, companyNumber: true },
  });

  let next = Math.max(
    1,
    ...companies.map((c: any) => (c.companyNumber ?? 0) + 1),
  );
  let changed = 0;

  for (const company of companies) {
    const wanted = isOwnCompany(company) ? OWN_COMPANY_NUMBER : null;

    if (wanted === OWN_COMPANY_NUMBER) {
      if (company.companyNumber === OWN_COMPANY_NUMBER) continue;
      // Somebody else may be sitting on 0 from an earlier run; move them on.
      const squatter = await prisma.company.findFirst({
        where: { tenantId, companyNumber: OWN_COMPANY_NUMBER },
        select: { id: true },
      });
      if (squatter && squatter.id !== company.id) {
        await prisma.company.update({ where: { id: squatter.id }, data: { companyNumber: next++ } });
      }
      await prisma.company.update({ where: { id: company.id }, data: { companyNumber: OWN_COMPANY_NUMBER } });
      changed++;
      continue;
    }

    if (company.companyNumber != null) continue;
    await prisma.company.update({ where: { id: company.id }, data: { companyNumber: next++ } });
    changed++;
  }

  return changed;
}
