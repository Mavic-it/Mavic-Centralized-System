"use client";
import { ObCardsLoading, ObPageLoading } from "./ob-loading";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, BriefcaseBusiness, CalendarDays, Clock3, MapPin, Plus, RefreshCw, RotateCcw } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Notice } from "../../components/ui/notice";
import { notifySuccess } from "../../lib/notifications";
import { obApi, obDate, obTime } from "./api";
import { replaceWorkspaceSearchParams } from "../../lib/replace-workspace-search-params";
import type { ObContext, ObRequest } from "./types";
import { ObRequestForm } from "./request-form";
import { ObRequestDrawer } from "./request-drawer";
import css from "./ob.module.css";
export function OfficialBusinessWorkspace({
  branchId,
  initialId,
  showHeading = true,
}: {
  branchId: string;
  initialId?: string | null;
  showHeading?: boolean;
}) {
  const cache = useQueryClient();
  const searchParams = useSearchParams();
  const requestedView = searchParams.get("obView");
  const view = requestedView === "review" ? "review" : "mine";
  const selected = searchParams.get("obId") ?? initialId ?? null;
  const [status, setStatus] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1),
    [employeeId, setEmployeeId] = useState(""),
    [reviewBranchId, setReviewBranchId] = useState("");
  const [filing, setFiling] = useState(false);
  function setView(nextView: string) {
    replaceWorkspaceSearchParams({
      obView: nextView === "review" ? "review" : null,
    });
  }
  function setSelected(id: string | null) {
    replaceWorkspaceSearchParams({ obId: id });
  }
  const context = useQuery({
    queryKey: ["official-business", "context"],
    queryFn: () => obApi<ObContext>("/context"),
  });
  const listView = context.data?.canReview
    ? context.data.canFile === false
      ? "review"
      : view
    : "mine";
  const effectiveBranchId = branchId || reviewBranchId;
  const hasFilters = Boolean(status || from || to || employeeId || (listView === "review" && !branchId && reviewBranchId));
  const params = new URLSearchParams({
    view: listView,
    status,
    from,
    to,
    page: String(page),
    ...(listView === "review" && effectiveBranchId ? { branchId: effectiveBranchId } : {}),
    ...(employeeId ? { employeeId } : {}),
  });
  for (const [key, value] of [...params]) if (!value) params.delete(key);
  const list = useQuery({
    queryKey: ["official-business", "list", params.toString()],
    queryFn: () =>
      obApi<{ items: ObRequest[]; hasNext: boolean; page: number }>(
        `/requests?${params}`,
      ),
    enabled: !!context.data,
    refetchInterval: 30000,
  });
  async function saved(id?: string) {
    await cache.invalidateQueries({
      predicate: (q) =>
        /attendance|dtr|schedule|official-business|notification/i.test(
          JSON.stringify(q.queryKey),
        ),
    });
    notifySuccess("Official Business request updated.");
    setFiling(false);
    if (id) setSelected(id);
  }
  if (context.isPending) return <ObPageLoading showHeading={showHeading} />;
  if (context.isError)
    return (
      <section className={css.panel}>
        <Notice tone="error" title="Official Business could not be loaded" actions={<Button variant="outline" onClick={() => void context.refetch()}>Retry</Button>}>
          {context.error.message}
        </Notice>
      </section>
    );
  return (
    <section className={css.panel}>
      {showHeading && (
        <header className={css.toolbar}>
          {showHeading && (
            <div>
              <p className={css.eyebrow}>Work away from the office</p>
              <h2>
                <BriefcaseBusiness size={22} aria-hidden="true" /> Official
                Business
              </h2>
              <p>
                File field or branch assignments and explain missing biometric
                punches.
              </p>
            </div>
          )}
        </header>
      )}
      {!context.data.ownEmployee && (
        <Notice title="Employee profile not linked" tone={context.data.canReview ? "info" : "warning"}>
          {!context.data.canFile && context.data.canReview
            ? "Your account can review Official Business requests."
            : context.data.canReview
              ? "You may file on behalf of an authorized employee."
              : "Link your employee record before filing."}
        </Notice>
      )}
      <div className={css.listToolbar}>
        <div className={css.filters}>
          {context.data.canReview && (
            <label>
              Requests
              <select
                value={listView}
                onChange={(e) => {
                  setView(e.target.value);
                  setEmployeeId("");
                  setPage(1);
                }}
              >
                {context.data.canFile && (
                  <option value="mine">My filings</option>
                )}
                <option value="review">Authorized requests</option>
              </select>
            </label>
          )}
          {listView === "review" && !branchId && context.data.branches.length > 1 && (
            <label>
              Branch
              <select
                value={reviewBranchId}
                onChange={(e) => {
                  setReviewBranchId(e.target.value);
                  setEmployeeId("");
                  setPage(1);
                }}
              >
                <option value="">All authorized branches</option>
                {context.data.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>{branch.name}</option>
                ))}
              </select>
            </label>
          )}
          {listView === "review" && (
            <label>
              Employee
              <select
                value={employeeId}
                onChange={(e) => {
                  setEmployeeId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All employees</option>
                {context.data.employees
                  .filter((e) => !effectiveBranchId || e.branchId === effectiveBranchId)
                  .map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <label>
            Status
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All statuses</option>
              {["PENDING", "APPROVED", "REJECTED", "CANCELLED"].map((s) => (
                <option key={s} value={s}>{s === "REJECTED" ? "Declined" : s.charAt(0) + s.slice(1).toLowerCase()}</option>
              ))}
            </select>
          </label>
          <label>
            From
            <input
              type="date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            To
            <input
              type="date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </label>
        </div>
        <div className={css.actions}>
          {hasFilters && (
            <Button
              variant="outline"
              onClick={() => {
                setStatus("");
                setFrom("");
                setTo("");
                setEmployeeId("");
                setReviewBranchId("");
                setPage(1);
              }}
            >
              <RotateCcw size={15} aria-hidden="true" /> Clear filters
            </Button>
          )}
          <Button
            variant="outline"
            aria-label="Refresh Official Business requests"
            onClick={() => void list.refetch()}
            disabled={list.isFetching}
          >
            <RefreshCw size={16} />
          </Button>
          {context.data.canFile && (
            <Button onClick={() => setFiling(true)}>
              <Plus size={16} /> File Official Business
            </Button>
          )}
        </div>
      </div>
      <div className={css.results}>
        {!list.isPending && !list.isError && (
          <div className={css.resultsHeading} aria-live="polite">
            <div>
              <h3>{listView === "review" ? "Requests to review" : "My requests"}</h3>
              <p>{list.data?.items.length ?? 0} shown on this page{hasFilters ? " · Filters applied" : ""}</p>
            </div>
          </div>
        )}
        {list.isPending ? (
          <ObCardsLoading />
        ) : list.isError ? (
          <div>
            <p className={css.error} role="alert">
              {list.error.message}
            </p>
            <Button onClick={() => void list.refetch()}>Retry</Button>
          </div>
        ) : !list.data.items.length ? (
          <div className={css.empty}>
            <BriefcaseBusiness size={30} />
            <h3>No Official Business requests in this view</h3>
            <p>{hasFilters ? "Try clearing the filters to see more requests." : "Requests will appear here when filed."}</p>
          </div>
        ) : (
          <>
            <div className={css.cards}>
              {list.data.items.map((r) => (
                <article key={r.id} className={css.card}>
                  <button
                    type="button"
                    className={css.cardHitArea}
                    aria-label={`Open ${r.employeeName}'s Official Business request for ${obDate(r.workDate)}`}
                    onClick={() => setSelected(r.id)}
                  />
                  <div className={css.cardTop}>
                    <span className={css.cardDate}><CalendarDays size={15} aria-hidden="true" /> {obDate(r.workDate)}</span>
                    <span className={css.badge} data-status={r.status}>
                      {r.status}
                    </span>
                  </div>
                  <h3>{r.employeeName}</h3>
                  <p className={css.cardFact}>
                    <Clock3 size={15} aria-hidden="true" />
                    {obTime(r.startsAt, r.timeZone)} -{" "}
                    {obTime(r.endsAt, r.timeZone)}
                  </p>
                  <p className={css.cardFact}><MapPin size={15} aria-hidden="true" /> {r.destination}</p>
                  <small>{r.branchName}</small>
                  {r.cancellationPending && <span className={css.cardAlert}>Cancellation needs review</span>}
                  <span className={css.cardAction} aria-hidden="true">
                    View request <ArrowUpRight size={16} />
                  </span>
                </article>
              ))}
            </div>
            <div className={css.footer}>
              <span>Page {page}</span>
              <div className={css.actions}>
                <Button
                  variant="outline"
                  disabled={page === 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  disabled={!list.data.hasNext}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
      {filing && context.data.canFile && (
        <ObRequestForm
          context={context.data}
          onClose={() => setFiling(false)}
          onSaved={(id) => void saved(id)}
        />
      )}
      {selected && (
        <ObRequestDrawer
          key={selected}
          id={selected}
          onClose={() => setSelected(null)}
          onSaved={() => void saved()}
        />
      )}
    </section>
  );
}
