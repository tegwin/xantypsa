import { getAppSession } from '@/lib/session';
import prisma from '@/lib/prisma';
import CompaniesClient from './CompaniesClient';

export default async function CompaniesPage() {
  const session = await getAppSession();
  if (!session?.user?.tenantId) return null;
  const companies = await prisma.company.findMany({
    // Prospects have their own section under Companies, so they are not
    // mixed into the customer list.
    where: { tenantId: session.user.tenantId, type: { not: 'prospect' } },
    include: { _count: { select: { contacts: true, tickets: true, contracts: true } } },
    // The MSP's own organisation is number 0, so numbering ascending puts it
    // at the top where it belongs; everything else keeps a stable order.
    orderBy: { companyNumber: 'asc' },
    take: 100,
  });
  return <CompaniesClient companies={companies.map((c) => ({
    id: c.id, companyNumber: c.companyNumber, accountNumber: c.accountNumber,
    isSystem: c.isSystem, isCatchAll: c.isCatchAll,
    name: c.name, type: c.type, industry: c.industry || '', phone: c.phone || '',
    email: c.email || '', website: c.website || '', logoUrl: c.logoUrl || '', city: c.city || '', isActive: c.isActive,
    contacts: c._count.contacts, tickets: c._count.tickets, contracts: c._count.contracts,
    createdAt: c.createdAt.toISOString(),
  }))} />;
}
