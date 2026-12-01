export type WorkspaceSearchUpdates = Readonly<
  Record<string, string | null | undefined>
>;

/** Replace selected URL state while preserving unrelated query parameters and the hash. */
export function replaceWorkspaceSearchParams(
  updates: WorkspaceSearchUpdates,
): void {
  if (typeof window === "undefined") return;

  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(updates)) {
    if (value == null || value === "") url.searchParams.delete(key);
    else url.searchParams.set(key, value);
  }

  window.history.replaceState(
    null,
    "",
    `${url.pathname}${url.search}${url.hash}`,
  );
}
