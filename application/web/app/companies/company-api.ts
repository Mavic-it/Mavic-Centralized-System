export type Company = {
  id: string; code: string; name: string; businessType: string | null;
  description: string | null; email: string | null; phone: string | null;
  address: string | null; status: "ACTIVE" | "INACTIVE";
  branchCount: number; activeBranchCount: number;
};
export type CompanyModule = {
  key: string; label: string; category: string; description: string | null; available: boolean;
  configurable: boolean; companyState: string | null; branchState: string | null;
  companyVersion: number | null; branchVersion: number | null;
  effectiveState: "ENABLED" | "READ_ONLY" | "WIND_DOWN" | "DISABLED";
};

export async function companyApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/api/companies${path}`, {
    credentials: "same-origin", cache: "no-store", ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = await response.json().catch(() => ({})) as { data?: T; message?: string | string[] };
  if (!response.ok) throw new Error(Array.isArray(body.message) ? body.message.join(". ") : body.message ?? "Company request failed.");
  return body.data as T;
}

export function fetchCompanies(search = "", status = "ALL", page = 1, pageSize = 20) {
  return companyApi<{ items: Company[]; total: number; page: number; pageSize: number }>(
    `?${new URLSearchParams({ search, status, page: String(page), pageSize: String(pageSize) })}`);
}

export async function fetchActiveCompanyOptions(): Promise<Company[]> {
  const first = await fetchCompanies("", "ACTIVE", 1, 100);
  const items = [...first.items];
  for (let page = 2; items.length < first.total; page += 1) {
    const result = await fetchCompanies("", "ACTIVE", page, 100);
    if (!result.items.length) break;
    items.push(...result.items);
  }
  return items;
}
