"use client";

import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ArrowRight, Boxes, Search } from "lucide-react";
import { RealtimeQueryProvider } from "../components/realtime-query-provider";
import { LoadingList } from "../components/content-loading";
import { PageHeader, PageHeading } from "../components/page-heading";
import { notifyError, notifySuccess } from "../lib/notifications";
import theme from "../components/ui/workspace-theme.module.css";
import styles from "./system-modules-workspace.module.css";

type SystemModule = {
  key: string; label: string; category: string; description: string | null; scope: string;
  available: boolean; configurable: boolean;
  dependencies: Array<{ key: string; label: string }>;
  configuredCompanies: number; configuredBranches: number;
};

async function moduleApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/system/modules${path}`, { credentials: "same-origin", cache: "no-store", ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } });
  const body = await response.json().catch(() => ({})) as { data?: T; message?: string | string[] };
  if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(". ") : body.message ?? "System module request failed.");
  return body.data as T;
}

export default function SystemModulesWorkspace() {
  const [client] = useState(() => new QueryClient());
  return <RealtimeQueryProvider client={client}><SystemModulesContent /></RealtimeQueryProvider>;
}

function SystemModulesContent() {
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("ALL");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const modules = useQuery({ queryKey: ["system-modules"], queryFn: () => moduleApi<SystemModule[]>("") });
  const change = useMutation({
    mutationFn: ({ key, available }: { key: string; available: boolean }) => moduleApi(`/${encodeURIComponent(key)}/availability`,
      { method: "PATCH", body: JSON.stringify({ available }) }),
    onSuccess: async () => { await client.invalidateQueries({ queryKey: ["system-modules"] }); notifySuccess("Platform module availability updated."); },
    onError: (error: Error) => notifyError(error.message),
  });
  const allModules = modules.data ?? [];
  const categories = ["ALL", ...new Set(allModules.map(module => module.category))];
  const filtered = allModules.filter(module =>
    (category === "ALL" || module.category === category) &&
    (status === "ALL" || module.available === (status === "AVAILABLE")) &&
    `${module.label} ${module.key} ${module.description ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));
  const pageSize = 6;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const clearFilters = () => { setSearch(""); setCategory("ALL"); setStatus("ALL"); setPage(1); };
  return <section className={`${theme.scope} ${styles.page}`}>
    <PageHeader className={styles.header}><div><p className={styles.eyebrow}>SYSTEM / MODULES</p><PageHeading>System modules</PageHeading>
      <p className={styles.muted}>Review deployed modules and manage platform availability.</p></div>
    </PageHeader>
    <div className={styles.summary} aria-label="Module summary"><div><span className={styles.summaryIcon}><Boxes size={19} aria-hidden="true" /></span><span><strong>{modules.isPending ? "—" : allModules.length}</strong><small>Deployed modules</small></span></div><div><strong>{modules.isPending ? "—" : allModules.filter(module => module.available).length}</strong><small>Available</small></div><div><strong>{modules.isPending ? "—" : allModules.filter(module => module.configurable).length}</strong><small>Configurable</small></div></div>
    <div className={styles.content}>
    <div className={styles.contentTop}><div><h2>Module directory</h2><p>Search, filter and open a module to review its settings.</p></div>
      <Link className={styles.companyLink} href="/companies">Manage company settings <ArrowRight size={16} aria-hidden="true" /></Link></div>
    <div className={styles.filters}><label>Find a module<span className={styles.searchInput}><Search size={16} aria-hidden="true" /><input value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or key" maxLength={100} /></span></label>
      <label>Status<select value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="ALL">All statuses</option><option value="AVAILABLE">Available</option><option value="UNAVAILABLE">Unavailable</option></select></label>
    </div>
    <div className={styles.categories} role="group" aria-label="Module category">{categories.map(value => <button key={value} type="button" className={category === value ? styles.categoryActive : ""} aria-pressed={category === value} onClick={() => { setCategory(value); setPage(1); }}>{value === "ALL" ? "All modules" : value.toLowerCase()} <span>{value === "ALL" ? allModules.length : allModules.filter(module => module.category === value).length}</span></button>)}</div>
    {modules.isPending ? <LoadingList label="Loading system modules" items={6} className={styles.list} itemClassName={styles.loadingRow} /> : modules.isError ? <div role="alert" className={styles.empty}>System modules could not be loaded. <button type="button" onClick={() => void modules.refetch()}>Retry</button></div> :
      filtered.length ? <><div className={styles.resultBar}><p>{filtered.length} {filtered.length === 1 ? "module" : "modules"} found</p><span>Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)}</span></div><div className={styles.list}>{visible.map(module => <details className={styles.card} key={module.key}>
        <summary className={styles.cardHead}><span className={styles.moduleIdentity}><span className={styles.category}>{module.category.toLowerCase()}</span><strong>{module.label}</strong><code>{module.key}</code></span>
          <span className={styles.summaryMeta}><span className={styles.scope}>{module.scope.toLowerCase()}</span><span className={`${styles.badge} ${module.available ? styles.available : styles.unavailable}`}>{module.available ? "Available" : "Unavailable"}</span></span></summary>
        <div className={styles.cardBody}>
        {module.description && <p className={styles.muted}>{module.description}</p>}
        <dl className={styles.meta}><div><dt>Scope</dt><dd>{module.scope.toLowerCase()}</dd></div><div><dt>Company overrides</dt><dd>{module.configuredCompanies}</dd></div><div><dt>Branch overrides</dt><dd>{module.configuredBranches}</dd></div>
          <div><dt>Required modules</dt><dd>{module.dependencies.length ? module.dependencies.map(item => item.label).join(", ") : "None"}</dd></div></dl>
        <div className={styles.actions}>{module.configurable ? <button type="button" disabled={change.isPending}
          onClick={() => { const available = !module.available;
            if (!available && !window.confirm(`Make ${module.label} unavailable on the platform? First disable it in all active companies and branches.`)) return;
            change.mutate({ key: module.key, available }); }}>
          {module.available ? "Make unavailable" : "Make available"}</button> : <span className={styles.muted}>Core module</span>}</div></div>
      </details>)}</div>{pageCount > 1 && <div data-table-pagination="" className={styles.pagination}><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Previous</button><span>Page {currentPage} of {pageCount}</span><button type="button" disabled={currentPage >= pageCount} onClick={() => setPage(currentPage + 1)}>Next</button></div>}</> : <div className={styles.empty}><strong>{allModules.length ? "No modules found" : "No modules deployed"}</strong><p>{allModules.length ? "Try another search, category or status." : "Deployed modules will appear here when available."}</p>{allModules.length > 0 && <button type="button" onClick={clearFilters}>Clear filters</button>}</div>}
    </div>
  </section>;
}
