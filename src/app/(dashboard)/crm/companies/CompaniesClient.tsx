"use client";
import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { PageHeader, Button, DataTable, Badge, SearchInput, Modal, Input, Select } from "@/components/ui";
import { Plus, Building2, Globe, MapPin, Eye, Pencil, Home } from "lucide-react";
import { formatDate } from "@/lib/utils";
import { COUNTRIES } from "@/lib/countries";
import toast from "react-hot-toast";
import Can from '@/components/Can';
import { useReferenceFormat } from '@/hooks/useReferenceFormat';
import { isOwnCompany } from '@/lib/companyNumber';

interface Company {
  id: string; companyNumber: number | null; accountNumber: string | null;
  isSystem: boolean; isCatchAll: boolean;
  name: string; type: string; industry: string; phone: string; email: string;
  website: string; logoUrl?: string; city: string; isActive: boolean; contacts: number; tickets: number; contracts: number; createdAt: string;
}

/**
 * The company's own logo where we have one, the generic icon otherwise.
 * The URL points at the customer's server, so a broken image falls back
 * rather than leaving a gap.
 */
function CompanyLogo({ name, logoUrl }: { name: string; logoUrl?: string }) {
  const [failed, setFailed] = useState(false);
  if (logoUrl && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logoUrl}
        alt=""
        onError={() => setFailed(true)}
        className="w-8 h-8 rounded-lg object-contain bg-white/5"
      />
    );
  }
  return (
    <div className="w-8 h-8 rounded-lg bg-brand-600/10 flex items-center justify-center">
      <Building2 className="h-4 w-4 text-brand-400" />
    </div>
  );
}

export default function CompaniesClient({ companies: initial }: { companies: Company[] }) {
  const router = useRouter();
  const { ref } = useReferenceFormat();
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: "", type: "customer", industry: "", email: "", phone: "", website: "", city: "", country: "", accountNumber: "" });
  const [saving, setSaving] = useState(false);

  // Search covers both numbers as well as the name, so a code read off an
  // invoice finds the company it belongs to.
  const filtered = initial.filter((c) =>
    `${c.name} ${c.industry} ${c.city} ${c.accountNumber ?? ''} ${ref('company', c.companyNumber)}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try {
      const res = await fetch("/api/companies", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      if (!res.ok) throw new Error("Failed"); toast.success("Company created"); setShowModal(false); router.refresh();
    } catch (err: any) { toast.error(err.message); } finally { setSaving(false); }
  }

  const columns = [
    // Two different things, deliberately side by side. The ID is ours and is
    // never typed in; the account number is theirs, from the accounting
    // package, and is.
    { key: "companyNumber", header: "ID", render: (c: Company) => (
      <span className="font-mono text-xs text-surface-400">{ref('company', c.companyNumber)}</span>
    ), className: "w-28" },
    { key: "accountNumber", header: "Account no.", render: (c: Company) => (
      c.accountNumber
        ? <span className="font-mono text-xs text-surface-300">{c.accountNumber}</span>
        : <span className="text-surface-600">-</span>
    ), className: "w-28" },
    { key: "name", header: "Company", render: (c: Company) => (
      <div className="flex items-center gap-3">
        <CompanyLogo name={c.name} logoUrl={c.logoUrl} />
        <div>
          <p className="flex items-center gap-2 font-medium text-surface-100">
            {c.name}
            {/* Your own organisation, not a customer. It was indistinguishable
                from the rest of the list, which is how internal work ended up
                filed against a client. */}
            {isOwnCompany(c) && (
              <span className="inline-flex items-center gap-1 rounded-md bg-brand-500/15 px-1.5 py-0.5 text-[11px] font-medium text-brand-300 ring-1 ring-inset ring-brand-500/30">
                <Home className="h-3 w-3" />
                Your organisation
              </span>
            )}
            {c.isCatchAll && (
              <span className="inline-flex items-center gap-1 rounded-md bg-surface-600/40 px-1.5 py-0.5 text-[11px] font-medium text-surface-300">
                Catch-all
              </span>
            )}
          </p>
          {c.industry && <p className="text-xs text-surface-500">{c.industry}</p>}
        </div>
      </div>
    )},
    { key: "type", header: "Type", render: (c: Company) => <Badge variant="status" status={c.type}>{c.type}</Badge> },
    { key: "city", header: "Location", render: (c: Company) => c.city ? <span className="flex items-center gap-1.5 text-surface-300"><MapPin className="h-3.5 w-3.5" />{c.city}</span> : <span className="text-surface-600"> - </span> },
    { key: "contacts", header: "Contacts", render: (c: Company) => <span className="text-surface-300">{c.contacts}</span> },
    { key: "tickets", header: "Tickets", render: (c: Company) => <span className="text-surface-300">{c.tickets}</span> },
    { key: "contracts", header: "Contracts", render: (c: Company) => <span className="text-surface-300">{c.contracts}</span> },
    { key: "actions", header: "", render: (c: Company) => (
      <button onClick={(e) => { e.stopPropagation(); router.push(`/crm/companies/${c.id}`); }}
        className="p-1.5 rounded-md hover:bg-surface-700 text-surface-400 hover:text-surface-200 transition-colors" title="View / Edit">
        <Pencil className="h-3.5 w-3.5" />
      </button>
    )},
  ];

  const update = (f: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((p) => ({ ...p, [f]: e.target.value }));

  return (
    <div className="space-y-6">
      <PageHeader title="Companies" description={`${initial.length} total companies`}
        actions={<Can module="crm" action="create"><Button icon={<Plus className="h-4 w-4" />} onClick={() => setShowModal(true)}>Add Company</Button></Can>} />
      <SearchInput value={search} onChange={setSearch} placeholder="Search companies..." className="max-w-md" />
      <DataTable columns={columns} data={filtered} emptyMessage="No companies found" onRowClick={(c: Company) => router.push(`/crm/companies/${c.id}`)} />
      <Modal open={showModal} onClose={() => setShowModal(false)} title="New Company"
        footer={<><Button variant="secondary" onClick={() => setShowModal(false)}>Cancel</Button><Button loading={saving} onClick={handleCreate}>Create</Button></>}>
        <form onSubmit={handleCreate} className="space-y-4">
          {/* The logo is fetched from this site when the company is saved. */}
          <Input label="Website" value={form.website} onChange={update("website")} placeholder="acme.com" />
          <Input label="Company Name" value={form.name} onChange={update("name")} required />
          <Select label="Type" value={form.type} onChange={update("type")} options={[
            {value:"prospect",label:"Prospect"},{value:"customer",label:"Customer"},{value:"vendor",label:"Vendor"},{value:"partner",label:"Partner"}
          ]} />
          <Input label="Industry" value={form.industry} onChange={update("industry")} />
          {/* Theirs, not ours: the code this customer has in Xero, QuickBooks
              or whatever the books are kept in. Optional, and left blank until
              the company is actually linked. */}
          <Input
            label="Account number"
            value={form.accountNumber}
            onChange={update("accountNumber")}
            placeholder="Their code in your accounting package"
          />
          <div className="grid grid-cols-2 gap-4">
            <Input label="Email" type="email" value={form.email} onChange={update("email")} />
            <Input label="Phone" value={form.phone} onChange={update("phone")} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Input label="City" value={form.city} onChange={update("city")} />
            <Select label="Country" value={form.country} onChange={update("country")}
              placeholder=" - Select country - "
              options={COUNTRIES.map(c => ({ value: c.name, label: c.name }))} />
          </div>
        </form>
      </Modal>
    </div>
  );
}
