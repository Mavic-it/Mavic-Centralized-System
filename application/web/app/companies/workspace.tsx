"use client";

import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Building2, Plus, X } from "lucide-react";
import { RealtimeQueryProvider } from "../components/realtime-query-provider";
import { LoadingList, LoadingRegion } from "../components/content-loading";
import { IconActionButton } from "../components/icon-action-button";
import { Skeleton } from "../components/loading-ui";
import { PageHeader, PageHeading } from "../components/page-heading";
import { Modal } from "../components/ui/modal";
import { notifyError, notifySuccess } from "../lib/notifications";
import theme from "../components/ui/workspace-theme.module.css";
import { companyApi, fetchCompanies, type Company, type CompanyModule } from "./company-api";
import styles from "./workspace.module.css";

type CompanyInput = { name: string; code: string; businessType: string; description: string; email: string; phone: string; address: string };
type CompanySection = "overview" | "modules" | "branches" | "access";
const sections: Array<{ key: CompanySection; label: string }> = [
  { key: "overview", label: "Overview" }, { key: "modules", label: "Modules" },
  { key: "branches", label: "Branches" }, { key: "access", label: "Access" },
];
const blank: CompanyInput = { name: "", code: "", businessType: "", description: "", email: "", phone: "", address: "" };

export default function CompaniesWorkspace() {
  const [client] = useState(() => new QueryClient());
  return <RealtimeQueryProvider client={client}><CompaniesContent /></RealtimeQueryProvider>;
}

function CompaniesContent() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [selectedChoice, setSelected] = useState<Company | null>(null);
  const [creating, setCreating] = useState(false);
  const [activeSection, setActiveSection] = useState<CompanySection>("overview");
  const [moduleBranchId, setModuleBranchId] = useState("");
  const [moduleSearch, setModuleSearch] = useState("");
  const [accessSearch, setAccessSearch] = useState("");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<CompanyInput>(blank);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const companies = useQuery({ queryKey: ["companies", search, status, page], queryFn: () => fetchCompanies(search, status, page) });
  const selected = companies.data?.items.find(company => company.id === selectedChoice?.id) ?? selectedChoice ?? companies.data?.items[0] ?? null;
  const modules = useQuery({ queryKey: ["companies", selected?.id, moduleBranchId, "modules"], queryFn: () => companyApi<CompanyModule[]>(`/${selected!.id}/modules${moduleBranchId ? `?branchId=${encodeURIComponent(moduleBranchId)}` : ""}`), enabled: Boolean(selected) });
  const branches = useQuery({ queryKey: ["companies", selected?.id, "branches"], queryFn: async () => {
    const items: Array<{id:string;name:string;status:string}> = [];
    for (let page = 1; ; page += 1) {
      const response = await fetch(`/api/branches?${new URLSearchParams({ companyId: selected!.id, pageSize: "100", page: String(page) })}`, { credentials: "same-origin", cache: "no-store" });
      const body = await response.json() as { data?: Array<{id:string;name:string;status:string}>; meta?: { total: number }; message?: string };
      if (!response.ok) throw new Error(body.message ?? "Branches could not be loaded.");
      items.push(...(body.data ?? []));
      if (!body.data?.length || items.length >= (body.meta?.total ?? items.length)) break;
    }
    return items;
  }, enabled: Boolean(selected) && (activeSection === "modules" || activeSection === "branches") });
  const unmapped = useQuery({ queryKey: ["companies", "unmapped"], queryFn: () => companyApi<Array<{id:string;code:string;name:string;employeeCount:number;reservationCount:number}>>("/unmapped-branches"), enabled: activeSection === "branches" });
  const access = useQuery({ queryKey: ["companies", selected?.id, "access", accessSearch],
    queryFn: () => companyApi<Array<{id:string;name:string;email:string;role:string;branchName:string|null;allowed:boolean}>>(`/${selected!.id}/access?search=${encodeURIComponent(accessSearch)}`),
    enabled: Boolean(selected) && activeSection === "access" });
  const refresh = async () => { await queryClient.invalidateQueries({ queryKey: ["companies"] }); };
  const save = useMutation({
    mutationFn: () => companyApi<Company>(editing ? `/${selected!.id}` : "", {
      method: editing ? "PATCH" : "POST",
      body: JSON.stringify({ ...(editing ? { ...form, code: undefined } : form),
        businessType: form.businessType.trim() || null, description: form.description.trim() || null,
        email: form.email.trim() || null, phone: form.phone.trim() || null, address: form.address.trim() || null }),
    }),
    onSuccess: async company => { setSelected(company); setEditing(false); setCreating(false); setActiveSection("overview"); await refresh(); notifySuccess("Company saved."); },
    onError: (error: Error) => notifyError(error.message),
  });
  const configure = useMutation({
    mutationFn: ({ companyId, branchId, key, state, expectedVersion }: { companyId: string; branchId: string; key: string; state: string; expectedVersion: number }) => companyApi(branchId ? `/branches/${encodeURIComponent(branchId)}/modules/${encodeURIComponent(key)}` : `/${companyId}/modules/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify({ state, expectedVersion }) }),
    onSuccess: async () => { await refresh(); notifySuccess("Module setting updated."); },
    onError: async (error: Error) => { await refresh(); notifyError(error.message); },
  });
  const changeModule = async (module: CompanyModule, state: string) => {
    const targetCompany = selected;
    const targetBranchId = moduleBranchId;
    if (!targetCompany) return;
    if (state === "DISABLED") {
      try {
        const impact = await companyApi<{ openRecords: number; canDisable: boolean; message: string; affectedModules: Array<{key:string;label:string}> }>(
          `/${targetCompany.id}/modules/${encodeURIComponent(module.key)}/impact${targetBranchId ? `?branchId=${encodeURIComponent(targetBranchId)}` : ""}`);
        if (!impact.canDisable) { notifyError(`${impact.message} ${impact.openRecords} open records remain.`); return; }
        if (impact.affectedModules.length && !window.confirm(`This also makes ${impact.affectedModules.map(item => item.label).join(", ")} unavailable. Continue?`)) return;
      } catch (error) { notifyError((error as Error).message); return; }
      if (!window.confirm(`Disable ${module.label} for ${targetBranchId ? "this branch" : targetCompany.name}? Its historical data will remain stored, but users will lose access.`)) return;
    }
    configure.mutate({ companyId: targetCompany.id, branchId: targetBranchId, key: module.key, state,
      expectedVersion: targetBranchId ? module.branchVersion ?? 0 : module.companyVersion ?? 0 });
  };
  const assign = useMutation({
    mutationFn: (branchId: string) => companyApi(`/branches/${encodeURIComponent(branchId)}/company`, { method: "PATCH", body: JSON.stringify({ companyId: selected!.id }) }),
    onSuccess: async () => { await refresh(); notifySuccess("Branch assigned to company."); },
    onError: (error: Error) => notifyError(error.message),
  });
  const updateAccess = useMutation({
    mutationFn: ({ userId, allowed }: { userId: string; allowed: boolean }) => companyApi(`/${selected!.id}/access/${encodeURIComponent(userId)}`,
      { method: "PATCH", body: JSON.stringify({ allowed }) }),
    onSuccess: async () => { await refresh(); notifySuccess("Company access updated. The account will need to sign in again."); },
    onError: (error: Error) => notifyError(error.message),
  });
  const changeStatus = useMutation({
    mutationFn: () => companyApi<Company>(`/${selected!.id}`, { method: "PATCH", body: JSON.stringify({ status: selected!.status === "ACTIVE" ? "INACTIVE" : "ACTIVE" }) }),
    onSuccess: async company => { setSelected(company); await refresh(); notifySuccess("Company status updated."); },
    onError: (error: Error) => notifyError(error.message),
  });
  const beginCreate = () => { setModuleBranchId(""); setActiveSection("overview"); setEditing(false); setCreating(true); setForm(blank); };
  const beginEdit = (company: Company) => { setSelected(company); setEditing(true); setCreating(false); setForm({ name: company.name, code: company.code, businessType: company.businessType ?? "", description: company.description ?? "", email: company.email ?? "", phone: company.phone ?? "", address: company.address ?? "" }); };
  const showForm = editing || creating;
  useEffect(() => { if (showForm) formHeadingRef.current?.focus(); }, [showForm, editing]);

  const configurableModules = modules.data?.filter(module => module.configurable &&
    `${module.label} ${module.key} ${module.category}`.toLowerCase().includes(moduleSearch.trim().toLowerCase())) ?? [];

  const renderCompanyFields = (inDrawer: boolean) => <div className={`${styles.formBody} ${inDrawer ? styles.drawerFormBody : ""}`}>
      <h3>Company identity</h3><div className={styles.fields}>
        <label>Company name <b aria-hidden="true">*</b><input required maxLength={200} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
        <label>Company code <b aria-hidden="true">*</b><input required disabled={editing} maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9_-]+" value={form.code} onChange={event => setForm({ ...form, code: event.target.value.toUpperCase() })} /></label>
        <label>Business type<input maxLength={120} value={form.businessType} onChange={event => setForm({ ...form, businessType: event.target.value })} /></label>
        <label className={styles.full}>Description<textarea rows={2} maxLength={2000} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
      </div>
      <h3>Contact details</h3><div className={styles.fields}>
        <label>Email<input type="email" maxLength={320} value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></label>
        <label>Phone<input maxLength={30} value={form.phone} onChange={event => setForm({ ...form, phone: event.target.value })} /></label>
        <label className={styles.full}>Address<input maxLength={1000} value={form.address} onChange={event => setForm({ ...form, address: event.target.value })} /></label>
      </div>
    </div>;
  const renderCompanyForm = () => <form className={styles.workspace} onSubmit={event => { event.preventDefault(); save.mutate(); }}>
    <div className={styles.formHeader}><p className={styles.eyebrow}>EDIT COMPANY</p><h2 ref={formHeadingRef} tabIndex={-1}>Edit {selected?.name}</h2><p className={styles.muted}>Start with the company identity. Contact details can be added now or later.</p></div>
    {renderCompanyFields(false)}
    <div className={styles.formActions}><button type="submit" className={styles.primary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save changes"}</button><button type="button" onClick={() => { setEditing(false); setCreating(false); }}>Cancel</button></div>
  </form>;

  return <section className={`${theme.scope} ${styles.page}`}>
    <PageHeader className={styles.header}>
      <div><p className={styles.eyebrow}>ORGANIZATION / COMPANIES</p><PageHeading>Companies</PageHeading><p className={styles.muted}>Manage company details, branches, modules and account access.</p></div>
      <button type="button" className={styles.primary} onClick={beginCreate}><Plus size={17} aria-hidden="true" /> Create company</button>
    </PageHeader>
    <div className={styles.layout}>
      <aside className={styles.directory} aria-label="Company directory">
        <div className={styles.directoryTop}><div><h2>Directory</h2><span>{companies.data?.total ?? "—"} companies</span></div></div>
        <div className={styles.filters}>
          <label>Search companies<input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Name or code" /></label>
          <label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
        </div>
        {companies.isPending ? <LoadingList label="Loading companies" items={4} className={styles.list} itemClassName={styles.loadingCompany} /> : companies.isError ? <p role="alert" className={styles.empty}>Companies could not be loaded. <button type="button" onClick={() => void companies.refetch()}>Retry</button></p> : companies.data?.items.length ? <div className={styles.list}>
          {companies.data.items.map(company => <button type="button" aria-current={selected?.id === company.id && !creating ? "true" : undefined} className={`${styles.company} ${selected?.id === company.id && !creating ? styles.selected : ""}`} key={company.id} onClick={() => { setSelected(company); setModuleBranchId(""); setEditing(false); setCreating(false); setActiveSection("overview"); }}>
            <span className={styles.companyIcon}><Building2 size={18} aria-hidden="true" /></span><span className={styles.companyName}><strong>{company.name}</strong><small>{company.code} · {company.activeBranchCount} {company.activeBranchCount === 1 ? "branch" : "branches"}</small></span><ArrowRight size={16} className={styles.companyArrow} aria-hidden="true" />
          </button>)}
        </div> : <p className={styles.empty}>No companies match these filters. Try a different search.</p>}
        {companies.data && companies.data.total > 20 && <div data-table-pagination="" className={styles.pagination}><button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><span>{page} / {Math.ceil(companies.data.total / 20)}</span><button type="button" disabled={page * 20 >= companies.data.total} onClick={() => setPage(page + 1)}>Next</button></div>}
      </aside>

      <div className={styles.detail}>
        {editing ? renderCompanyForm() : selected ? <article className={styles.workspace}>
          <header className={styles.companyHero}>
            <div className={styles.heroIdentity}><span className={styles.heroIcon}><Building2 size={25} aria-hidden="true" /></span><div><p className={styles.eyebrow}>COMPANY WORKSPACE</p><h2>{selected.name}</h2><div className={styles.heroMeta}><span className={styles.code}>{selected.code}</span><span className={`${styles.status} ${selected.status === "ACTIVE" ? styles.statusActive : styles.statusInactive}`}>{selected.status === "ACTIVE" ? "Active" : "Inactive"}</span>{selected.businessType && <span>{selected.businessType}</span>}</div></div></div>
            <button type="button" onClick={() => beginEdit(selected)}>Edit details</button>
          </header>
          <nav className={styles.sectionNav} aria-label="Company sections">{sections.map(section => <button key={section.key} type="button" aria-pressed={activeSection === section.key} className={activeSection === section.key ? styles.sectionActive : ""} onClick={() => { if (section.key === "overview") setModuleBranchId(""); setActiveSection(section.key); }}>{section.label}{section.key === "branches" && selected.branchCount > 0 && <span>{selected.branchCount}</span>}</button>)}</nav>
          <div className={styles.sectionContent}>
            {activeSection === "overview" && <section aria-label="Company overview">
              <div className={styles.metrics} aria-label={`${selected.name} summary`}><div><span>Total branches</span><strong>{selected.branchCount}</strong></div><div><span>Active branches</span><strong>{selected.activeBranchCount}</strong></div><div><span>Available modules</span><strong>{modules.data?.filter(module => module.effectiveState !== "DISABLED").length ?? "—"}</strong></div></div>
              <div className={styles.overviewGrid}><div><h3>About this company</h3><p>{selected.description || "No description added yet."}</p></div><dl><div><dt>Business type</dt><dd>{selected.businessType || "Not added"}</dd></div><div><dt>Email</dt><dd>{selected.email || "Not added"}</dd></div><div><dt>Phone</dt><dd>{selected.phone || "Not added"}</dd></div><div><dt>Address</dt><dd>{selected.address || "Not added"}</dd></div></dl></div>
              <div className={styles.statusAction}><div><strong>Company status</strong><p>{selected.status === "ACTIVE" && selected.activeBranchCount > 0 ? "Deactivate every active branch before deactivating this company." : "Set whether this company is active in the workspace."}</p></div><button type="button" disabled={changeStatus.isPending || selected.activeBranchCount > 0 && selected.status === "ACTIVE"} onClick={() => changeStatus.mutate()}>{selected.status === "ACTIVE" ? "Deactivate company" : "Activate company"}</button></div>
            </section>}
            {activeSection === "modules" && <section aria-label="Module availability"><div className={styles.sectionHeading}><div><h3>Module availability</h3><p>Choose company defaults or narrow access for one branch.</p></div></div>
              <div className={styles.toolbar}><label>Configure for<select value={moduleBranchId} onChange={event => setModuleBranchId(event.target.value)}><option value="">Entire company</option>{branches.data?.map(branch => <option value={branch.id} key={branch.id}>{branch.name}</option>)}</select></label><label>Find module<input value={moduleSearch} onChange={event => setModuleSearch(event.target.value)} placeholder="Search modules" /></label></div>
              {branches.isError && <p role="alert">Branch options could not be loaded. <button type="button" onClick={() => void branches.refetch()}>Retry</button></p>}
              {modules.isPending ? <LoadingList label="Loading module settings" items={5} /> : modules.isError ? <p role="alert">Module settings could not be loaded. <button type="button" onClick={() => void modules.refetch()}>Retry</button></p> : configurableModules.length ? <div className={styles.moduleList}>{configurableModules.map(module => <label key={module.key}><span><strong>{module.label}</strong><small>{module.category} · Effective: {module.effectiveState.toLowerCase().replaceAll("_", " ")}{moduleBranchId && module.companyState ? ` · Company: ${module.companyState.toLowerCase().replaceAll("_", " ")}` : ""}</small></span><select aria-label={`${module.label} availability`} disabled={configure.isPending} value={moduleBranchId ? module.branchState ?? "INHERIT" : module.companyState ?? "DEFAULT"} onChange={event => void changeModule(module, event.target.value)}>{moduleBranchId ? <option value="INHERIT">Inherit company</option> : <option value="DEFAULT" disabled>Default ({module.effectiveState.toLowerCase().replaceAll("_", " ")})</option>}<option value="ENABLED">Enabled</option><option value="READ_ONLY">Read only</option><option value="WIND_DOWN">Wind down</option><option value="DISABLED">Disabled</option></select></label>)}</div> : <p className={styles.empty}>No modules match your search.</p>}
            </section>}
            {activeSection === "branches" && <section aria-label="Company branches"><div className={styles.sectionHeading}><div><h3>Branches</h3><p>Review branches assigned to {selected.name} and branches still awaiting ownership.</p></div><Link href="/branches">Manage branches <ArrowRight size={15} aria-hidden="true" /></Link></div>
              <h4>Assigned to this company</h4>{branches.isPending ? <LoadingList label="Loading company branches" items={2} /> : branches.isError ? <p role="alert">Branches could not be loaded. <button type="button" onClick={() => void branches.refetch()}>Retry</button></p> : branches.data?.length ? <div className={styles.recordList}>{branches.data.map(branch => <div key={branch.id}><span><strong>{branch.name}</strong><small>Owned by {selected.name}</small></span><span className={`${styles.status} ${branch.status === "ACTIVE" ? styles.statusActive : styles.statusInactive}`}>{branch.status.toLowerCase()}</span></div>)}</div> : <p className={styles.empty}>No branches are assigned to this company.</p>}
              <h4>Awaiting ownership</h4><p className={styles.helper}>Check a branch&apos;s records before assigning it. Existing ownership cannot be changed here.</p>{unmapped.isPending ? <LoadingList label="Checking branch ownership" items={2} /> : unmapped.isError ? <p role="alert">Unassigned branches could not be loaded. <button type="button" onClick={() => void unmapped.refetch()}>Retry</button></p> : unmapped.data?.length ? <div className={styles.recordList}>{unmapped.data.map(branch => <div key={branch.id}><span><strong>{branch.name}</strong><small>{branch.code} · {branch.employeeCount} employees · {branch.reservationCount} reservations</small></span><button type="button" disabled={assign.isPending} onClick={() => { if (window.confirm(`Assign ${branch.name} (${branch.code}) to ${selected.name}? Check this ownership against existing records before continuing.`)) assign.mutate(branch.id); }}>Assign here</button></div>)}</div> : <p className={styles.empty}>All branches have a company.</p>}
            </section>}
            {activeSection === "access" && <section aria-label="Company access"><div className={styles.sectionHeading}><div><h3>Company access</h3><p>Membership limits existing branch grants. Changes end the account&apos;s current session.</p></div></div>
              <div className={styles.accessToolbar}><label className={styles.accessSearch}>Find account<input value={accessSearch} onChange={event => setAccessSearch(event.target.value)} placeholder="Name or email" maxLength={100} /></label><span className={styles.accessCount}>{access.isPending ? "Loading accounts" : access.isError ? "Accounts unavailable" : `${access.data?.length ?? 0} ${access.data?.length === 1 ? "account" : "accounts"}`}</span></div>
              {access.isPending ? <LoadingList label="Loading company accounts" items={4} /> : access.isError ? <p role="alert">Account access could not be loaded. <button type="button" onClick={() => void access.refetch()}>Retry</button></p> : access.data?.length ? <div className={`${styles.recordList} ${styles.accessList}`}><div className={styles.accessListHeader} aria-hidden="true"><span>Account</span><span>Company access</span></div>{access.data.map(account => <div key={account.id}><span><strong>{account.name}</strong><small>{account.email} · {account.role.replaceAll("_", " ")}{account.branchName ? ` · ${account.branchName}` : ""}</small></span><label className={styles.accessToggle}><input type="checkbox" role="switch" aria-label={`${account.name} company access`} checked={account.allowed} disabled={updateAccess.isPending} onChange={event => updateAccess.mutate({ userId: account.id, allowed: event.target.checked })} /><span className={styles.switchTrack} aria-hidden="true" /><span>{account.allowed ? "Allowed" : "No access"}</span></label></div>)}</div> : <p className={styles.empty}>No matching accounts.</p>}
            </section>}
          </div>
        </article> : companies.isPending ? <LoadingRegion label="Loading company overview" className={styles.workspace}><div aria-hidden="true" className={styles.loadingDetail}><Skeleton /><Skeleton /><Skeleton /></div></LoadingRegion> : <div className={styles.workspace}><div className={styles.empty}><h2>Select a company</h2><p>Choose a company from the directory or create a new one.</p></div></div>}
      </div>
    </div>
    {creating && <Modal aria-labelledby="create-company-title" busy={save.isPending} className={styles.createDrawer} onClose={() => setCreating(false)} presentation="drawer"><form className={styles.drawerForm} data-form-layout="standard" data-form-scroll="contained" onSubmit={event => { event.preventDefault(); save.mutate(); }}><header data-drawer-header="" className={styles.formHeader}><div><p className={styles.eyebrow}>NEW COMPANY</p><h2 id="create-company-title" ref={formHeadingRef} tabIndex={-1}>Create company</h2><p className={styles.muted}>Start with the company identity. Contact details can be added now or later.</p></div><IconActionButton className="app-modal-close" disabled={save.isPending} icon={X} label="Close create company form" onClick={() => setCreating(false)} /></header>{renderCompanyFields(true)}<footer className={`${styles.formActions} ${styles.drawerFormActions}`}><button type="submit" className={styles.primary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Create company"}</button><button type="button" disabled={save.isPending} onClick={() => setCreating(false)}>Cancel</button></footer></form></Modal>}
  </section>;
}
