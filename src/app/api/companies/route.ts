import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { withTenant, jsonResponse, errorResponse, parseSearchParams } from '@/lib/api';
import { dispatchWebhookEvent } from '@/lib/webhooks';
import { normaliseDomains } from '@/lib/emailRouting';
import { lookupLogoFromWebsite } from '@/lib/websiteLookup';
import { nextCompanyNumber } from '@/lib/companyNumber';

/**
 * Is this accounting code already on another company in this tenant?
 *
 * Checked here rather than left to the unique index, so a clash reads as a
 * sentence instead of a Prisma constraint error.
 */
async function accountNumberTaken(
  tenantId: string,
  accountNumber: string | null,
  exceptCompanyId?: string,
): Promise<boolean> {
  if (!accountNumber) return false;
  const clash = await prisma.company.findFirst({
    where: {
      tenantId,
      accountNumber,
      ...(exceptCompanyId ? { id: { not: exceptCompanyId } } : {}),
    },
    select: { id: true },
  });
  return !!clash;
}

export const GET = withTenant(async (req: NextRequest, session: any) => {
  const p = parseSearchParams(req.url);
  const tenantId = session.user.tenantId;

  const where: any = { tenantId };
  if (p.search) {
    where.OR = [
      { name: { contains: p.search, mode: 'insensitive' } },
      { email: { contains: p.search, mode: 'insensitive' } },
      { phone: { contains: p.search, mode: 'insensitive' } },
    ];
  }
  if (p.type) where.type = p.type;
  if (p.status === 'active') where.isActive = true;
  if (p.status === 'inactive') where.isActive = false;

  const [items, total] = await Promise.all([
    prisma.company.findMany({
      where,
      skip: p.skip,
      take: p.limit,
      orderBy: { [p.sortBy]: p.sortDir },
      include: {
        _count: { select: { contacts: true, tickets: true, contracts: true, invoices: true } },
      },
    }),
    prisma.company.count({ where }),
  ]);

  return jsonResponse({ items, total, page: p.page, limit: p.limit, pages: Math.ceil(total / p.limit) });
}, 'crm', 'read');

export const POST = withTenant(async (req: NextRequest, session: any) => {
  const body = await req.json();
  if (!body.name) return errorResponse('Company name is required');

  const accountNumber = body.accountNumber?.trim() || null;
  if (await accountNumberTaken(session.user.tenantId, accountNumber)) {
    return errorResponse(`Account number ${accountNumber} is already on another company`, 400);
  }

  const company = await prisma.company.create({
    data: {
      tenantId: session.user.tenantId,
      // Counts on from the highest in use. Never 0: that is the MSP's own
      // organisation and nothing else.
      companyNumber: await nextCompanyNumber(prisma, session.user.tenantId),
      name: body.name,
      type: body.type || 'prospect',
      email: body.email || null,
      phone: body.phone || null,
      website: body.website || null,
      // Fetched from the website rather than asked for. Null when the site
      // declares none, and every place that shows a logo falls back to the
      // generic icon, so nothing here needs to succeed.
      logoUrl: body.logoUrl || (body.website ? await lookupLogoFromWebsite(body.website) : null),
      emailDomains: normaliseDomains(body.emailDomains),
      address1: body.address1 || null,
      address2: body.address2 || null,
      address3: body.address3 || null,
      city: body.city || null,
      state: body.state || null,
      postcode: body.postcode || body.zip || null,
      country: body.country || null,
      industry: body.industry || null,
      notes: body.notes || null,
      // Typed in, not generated: this is the company's code in the accounting
      // package. Blank stays null so the per-tenant unique index does not see
      // every unlinked company as a duplicate empty string.
      accountNumber,
      // Auto-create "Main" site with company address
      sites: {
        create: {
          tenantId: session.user.tenantId,
          name: 'Main',
          isDefault: true,
          address1: body.address1 || null,
          address2: body.address2 || null,
          address3: body.address3 || null,
          city: body.city || null,
          state: body.state || null,
          postcode: body.postcode || body.zip || null,
          country: body.country || null,
          phone: body.phone || null,
          email: body.email || null,
        },
      },
    },
    include: { sites: true },
  });

  await prisma.auditLog.create({
    data: {
      tenantId: session.user.tenantId,
      userId: session.user.id,
      action: 'created',
      entityType: 'company',
      entityId: company.id,
      changes: { name: company.name },
    },
  });

  // Dispatch webhook
  dispatchWebhookEvent(session.user.tenantId, 'company.created', company);

  return jsonResponse(company, 201);
}, 'crm', 'write');
