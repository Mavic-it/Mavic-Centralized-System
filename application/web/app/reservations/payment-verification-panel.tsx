"use client";
import { FormLayout } from "@/app/components/ui/form-layout";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { QueryClient, useQuery } from "@tanstack/react-query";
import { LoadingRows } from "../components/content-loading";
import { RequiredMark } from "../components/required-mark";
import { Skeleton } from "../components/loading-ui";
import Link from "next/link";
import Image from "next/image";
import { Modal } from "../components/ui/modal";
import { reservationRequest, qs } from "./types";
import { RealtimeQueryProvider } from "../components/realtime-query-provider";
import { replaceWorkspaceSearchParams } from "../lib/replace-workspace-search-params";
import { scheduleDebouncedSearch } from "../lib/schedule-debounced-search";
import {
  paymentDate,
  paymentMoney,
  type PaymentQueueRow,
  type PaymentDetail,
  type PaymentCapabilities,
} from "./payment-types";
import s from "./payments.module.css";
const label = (value: string) => value.replaceAll("_", " ");
const checks = [
  "Correct official receiving account",
  "Actual funds received in the company account",
  "Correct amount received",
  "Matching transaction reference",
  "Correct transaction date",
  "Transaction not allocated to another reservation",
];
export function PaymentVerificationPanel({
  branchId,
  embedded = false,
  onDecisionSaved,
}: {
  branchId: string;
  embedded?: boolean;
  onDecisionSaved?: () => void;
}) {
  const [client] = useState(() => new QueryClient());

  return (
    <RealtimeQueryProvider client={client}>
      <PaymentVerificationContent
        branchId={branchId}
        embedded={embedded}
        onDecisionSaved={onDecisionSaved}
      />
    </RealtimeQueryProvider>
  );
}

function PaymentVerificationContent({
  branchId,
  embedded,
  onDecisionSaved,
}: {
  branchId: string;
  embedded: boolean;
  onDecisionSaved?: () => void;
}) {
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId");
  const [rows, setRows] = useState<PaymentQueueRow[]>([]),
    [caps, setCaps] = useState<PaymentCapabilities | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [status, setStatus] = useState("AWAITING_VERIFICATION"),
    [method, setMethod] = useState(""),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [page, setPage] = useState(1);
  const [action, setAction] = useState(""),
    [checked, setChecked] = useState<boolean[]>(checks.map(() => false));
  const detailQuery = useQuery({
    queryKey: ["reservation-payment-verification", paymentId],
    queryFn: () =>
      reservationRequest<PaymentDetail>(
        `/payment-verifications/${encodeURIComponent(paymentId!)}`,
      ),
    enabled: Boolean(paymentId),
    retry: false,
  });
  const detail = detailQuery.data ?? null;
  const detailId = detail?.id ?? null;
  const [proofOpen, setProofOpen] = useState(false);
  const [proofAsset, setProofAsset] = useState<{
    url: string;
    mime: string;
  } | null>(null);
  const [proofLoading, setProofLoading] = useState(false);
  const [proofError, setProofError] = useState("");
  const [proofAttempt, setProofAttempt] = useState(0);
  useEffect(() => {
    if (!proofOpen || !detailId) return;
    const controller = new AbortController();
    let active = true;
    fetch(
      `/api/reservations/payment-verifications/${encodeURIComponent(detailId)}/proof`,
      {
        credentials: "same-origin",
        cache: "no-store",
        signal: controller.signal,
      },
    )
      .then(async (response) => {
        if (!response.ok) throw new Error("Unable to load the private proof.");
        const blob = await response.blob();
        const mime = (response.headers.get("content-type") ?? blob.type)
          .split(";")[0]
          .trim()
          .toLowerCase();
        if (!["image/jpeg", "image/png", "application/pdf"].includes(mime))
          throw new Error("This proof file type cannot be previewed here.");
        return { blob, mime };
      })
      .then(({ blob, mime }) => {
        const url = URL.createObjectURL(blob);
        if (active) setProofAsset({ url, mime });
        else URL.revokeObjectURL(url);
      })
      .catch((cause: unknown) => {
        if (!active || controller.signal.aborted) return;
        setProofError(
          cause instanceof Error
            ? cause.message
            : "Unable to load the private proof.",
        );
      })
      .finally(() => {
        if (active) setProofLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [detailId, proofAttempt, proofOpen]);
  useEffect(
    () => () => {
      if (proofAsset) URL.revokeObjectURL(proofAsset.url);
    },
    [proofAsset],
  );
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const access = await reservationRequest<PaymentCapabilities>(
        "/payment-verifications/access",
      );
      setCaps(access);
      if (!embedded) {
        const data = await reservationRequest<PaymentQueueRow[]>(
          `/payment-verifications${qs({ branchId, status, method, search: query, page, from: from ? `${from}T00:00:00+08:00` : undefined, to: to ? `${to}T23:59:59.999+08:00` : undefined })}`,
        );
        setRows(data);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Unable to load payment verification.",
      );
    } finally {
      setLoading(false);
    }
  }, [branchId, status, method, query, page, from, to, embedded]);
  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    if (embedded) return () => clearTimeout(initial);
    const timer = setInterval(() => void load(), 30000);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [embedded, load]);
  useEffect(() => {
    if (embedded) return;
    return scheduleDebouncedSearch(search, query, (nextQuery) => {
      setQuery(nextQuery);
      setPage(1);
    });
  }, [embedded, query, search]);
  function open(id: string) {
    setAction("");
    setError("");
    replaceWorkspaceSearchParams({ paymentId: id });
  }
  function closeDetail() {
    closeProof();
    replaceWorkspaceSearchParams({ paymentId: null });
    setAction("");
  }
  function closeProof() {
    setProofOpen(false);
    setProofAsset(null);
    setProofLoading(false);
    setProofError("");
  }
  function openProof() {
    setProofAsset(null);
    setProofError("");
    setProofLoading(true);
    setProofOpen(true);
  }
  function retryProof() {
    setProofAsset(null);
    setProofError("");
    setProofLoading(true);
    setProofAttempt((attempt) => attempt + 1);
  }
  async function decide(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!detail) return;
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    try {
      await reservationRequest(
        `/payment-verifications/${detail.id}/${action}`,
        {
          method: "POST",
          body: JSON.stringify({
            notes: String(data.get("notes")),
            refundReference:
              action === "confirm-refund"
                ? String(data.get("refundReference"))
                : undefined,
            verifiedAmount:
              action === "verify" ? Number(data.get("amount")) : undefined,
            independentlyChecked: ["verify", "confirm-refund"].includes(action)
              ? checked.every(Boolean)
              : undefined,
          }),
        },
      );
      setMessage(`Payment decision saved: ${action}.`);
      setAction("");
      await load();
      await detailQuery.refetch();
      onDecisionSaved?.();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Unable to save payment decision.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
    {!embedded && (
    <section className={s.panel}>
      <div className={s.heading}>
        <div>
          <h2>Payment Verification</h2>
          <p>
            Check the actual Bank / GCash transaction history before verifying a
            payment.
          </p>
        </div>
        <button
          type="button"
          disabled={loading || busy}
          onClick={() => void load()}
        >
          Refresh queue
        </button>
      </div>
      <FormLayout
        className={s.filters}
        aria-label="Filter payment submissions"
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(search.trim());
          setPage(1);
        }}
      >
        <div
          className={s.filterGrid}
          data-form-grid="custom"
          data-form-span="full"
        >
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
              {[
                "AWAITING_VERIFICATION",
                "VERIFIED",
                "REJECTED",
                "RESUBMISSION_REQUESTED",
                "REFUNDED",
              ].map((v) => (
                <option key={v} value={v}>
                  {label(v)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Method
            <select
              value={method}
              onChange={(e) => {
                setMethod(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All methods</option>
              <option value="BANK_TRANSFER">Bank Transfer</option>
              <option value="GCASH">GCash</option>
            </select>
          </label>
          <label>
            Submitted from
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
            Submitted through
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
        <div
          className={s.searchRow}
          data-form-grid="custom"
          data-form-span="full"
        >
          <label>
            Customer / reservation
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              maxLength={200}
            />
          </label>
          <span className={s.searchAction}>
            <button type="submit">Search</button>
          </span>
        </div>
      </FormLayout>
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
      {message && <p role="status">{message}</p>}
      {loading && <p role="status">Refreshing payment submissions…</p>}
      <p className={s.queueSummary}>
        {status === "AWAITING_VERIFICATION"
          ? "Awaiting verification"
          : "Matching payments"}
        : <strong>{loading && !rows.length ? <Skeleton className="loading-count" /> : rows[0]?.total ?? 0}</strong>
      </p>
      <div data-table-scroll=""
        className={s.tableWrap}
        role="region"
        aria-label="Payment verification results"
        tabIndex={0}
      >
        <table data-table-design="standard" className={s.queueTable}>
          <thead>
            <tr>
              {[
                "Reservation / customer",
                "Branch / space",
                "Submitted payment",
                "Submitted at",
                "Status",
                "Action",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody aria-busy={loading}>
            {loading && !rows.length && <LoadingRows columns={6} />}
            {rows.map((row) => (
              <tr key={row.id}>
                <td>
                  <div className={s.queueCell}>
                    <strong>{row.reference}</strong>
                    <span>{row.customerName}</span>
                  </div>
                </td>
                <td>
                  <div className={s.queueCell}>
                    <strong>{row.branchName}</strong>
                    <span>{row.spaceName}</span>
                  </div>
                </td>
                <td>
                  <div className={s.queuePayment}>
                    <strong>{paymentMoney(row.submittedAmount)}</strong>
                    <span>of {paymentMoney(row.totalAmount)} due</span>
                    <small>{label(row.paymentMethod)}</small>
                  </div>
                </td>
                <td>
                  <time dateTime={row.submittedAt}>
                    {paymentDate(row.submittedAt)}
                  </time>
                </td>
                <td>
                  <span className={s.badge}>{label(row.status)}</span>
                  {row.needsReconciliation && (
                    <p className={s.error}>Hold expired — reconcile funds</p>
                  )}
                </td>
                <td>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void open(row.id)}
                  >
                    Review
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!loading && !error && !rows.length && <p>No matching payment submissions.</p>}
      <div className={s.actions}>
        <button
          type="button"
          disabled={page === 1 || loading}
          onClick={() => setPage((p) => p - 1)}
        >
          Previous
        </button>
        <span>Page {page}</span>
        <button
          type="button"
          disabled={rows.length < 50 || loading}
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
    </section>
    )}
      {paymentId && !detail && detailQuery.isPending && (
        <Modal
          className={s.dialog}
          aria-label="Loading payment review"
          onClose={closeDetail}
          busy
        ><header data-drawer-header=""><h2>Payment review</h2><button type="button" className="app-modal-close" aria-label="Close drawer" onClick={closeDetail} disabled={true}><span aria-hidden="true">×</span></button></header>
          <p role="status">Loading payment details…</p>
        </Modal>
      )}
      {paymentId && detailQuery.isError && (
        <Modal
          className={s.dialog}
          aria-label="Payment review unavailable"
          onClose={closeDetail}
        ><header data-drawer-header=""><h2>Payment review</h2><button type="button" className="app-modal-close" aria-label="Close drawer" onClick={closeDetail}><span aria-hidden="true">×</span></button></header>
          <p role="alert">
            {detailQuery.error instanceof Error
              ? detailQuery.error.message
              : "Unable to load submission."}
          </p>
          <button type="button" onClick={() => void detailQuery.refetch()}>
            Retry
          </button>
        </Modal>
      )}
      {detail && (
        <Modal
          aria-labelledby="payment-review-title"
          className={`${s.dialog} ${s.paymentDrawer}`}
          onClose={closeDetail}
          busy={busy}
        >
          <header data-drawer-header="" className={s.reviewHeader}>
            <div>
              <p className={s.reviewEyebrow}>Payment verification</p>
              <h2 id="payment-review-title">Payment review</h2>
              <p className={s.reviewReference}>{detail.reference}</p>
            </div>
            <button
              type="button"
              className={s.closeButton}
              disabled={busy}
              onClick={closeDetail}
            >
              Close
            </button>
          </header>
          <div className={s.reviewBody}>
            <div className={s.reviewSummary}>
              <span className={s.reviewStatus}>{label(detail.status)}</span>
              <p>Compare the submitted details with funds received.</p>
              {message && <p role="status">{message}</p>}
              {embedded && loading && !caps && !error && (
                <p role="status">Checking payment review access…</p>
              )}
              {embedded && error && !action && (
                <p className={s.error} role="alert">{error}</p>
              )}
            </div>
            <div className={s.grid}>
              <section className={s.reviewCard}>
                <h3>Reservation</h3>
                <dl className={s.detailList}>
                  <div><dt>Customer</dt><dd>{detail.customerName || "—"}</dd></div>
                  <div><dt>Email</dt><dd>{detail.customerEmail || "—"}</dd></div>
                  <div><dt>Phone</dt><dd>{detail.customerPhone || "—"}</dd></div>
                  <div><dt>Branch / space</dt><dd>{detail.branchName} · {detail.spaceName}</dd></div>
                  <div><dt>Reservation time</dt><dd>{paymentDate(detail.startAt)} – {paymentDate(detail.endAt)}</dd></div>
                  <div><dt>Total due</dt><dd>{paymentMoney(detail.totalAmount)}</dd></div>
                  <div><dt>Reservation status</dt><dd>{label(detail.reservationStatus)}</dd></div>
                </dl>
              <Link
                className={s.reservationLink}
                href={`/reservations/list?reservationId=${encodeURIComponent(detail.reservationId)}`}
              >
                View reservation
              </Link>
              </section>
              <section className={s.reviewCard}>
                <h3>Submitted transaction</h3>
                <dl className={s.detailList}>
                  <div><dt>Method</dt><dd>{label(detail.paymentMethod)}</dd></div>
                  <div><dt>Receiving account</dt><dd>{detail.account.bankName || detail.account.paymentMethod}</dd></div>
                  <div><dt>Account name</dt><dd>{detail.account.accountName}</dd></div>
                  <div><dt>Account number</dt><dd>{detail.account.accountNumber}</dd></div>
                  <div><dt>Reference</dt><dd>{detail.transactionReference || "—"}</dd></div>
                  <div><dt>Submitted amount</dt><dd>{paymentMoney(detail.submittedAmount)}</dd></div>
                  <div><dt>Payment date</dt><dd>{paymentDate(detail.paymentDateTime)}</dd></div>
                  <div><dt>Submitted</dt><dd>{paymentDate(detail.submittedAt)}</dd></div>
                </dl>
                {detail.notes && <p className={s.transactionNotes}>{detail.notes}</p>}
              </section>
            </div>
            <section className={s.reviewCard} aria-labelledby="payment-proof-title">
              <div className={s.proofHeading}>
                <div>
                  <h3 id="payment-proof-title">Payment proof</h3>
                  <p>Use as supporting evidence; confirm the actual funds received independently.</p>
                </div>
                <button
                  type="button"
                  className={s.proofLink}
                  onClick={openProof}
                >
                  View proof
                </button>
              </div>
              <p className={s.proofNote}>
                Opens in a secure viewer here without leaving the payment review.
              </p>
            </section>
            {(detail.needsReconciliation || detail.expiredAt || detail.reservationStatus === "CANCELLED") && (
              <p className={`${s.error} ${s.reconciliationNotice}`} role="alert">
                This reservation has expired or was cancelled. Verifying received money records it for reconciliation; it will not restore or confirm the reservation. Arrange any refund separately and record it only after independent confirmation.
              </p>
            )}
            {detail.rejectionReason && (
              <p className={`${s.error} ${s.reconciliationNotice}`} role="alert">Reason for declining: {detail.rejectionReason}</p>
            )}
            <section className={s.reviewCard} aria-labelledby="payment-history-title">
              <h3 id="payment-history-title">Verification history</h3>
              {detail.history.length ? (
                <ol className={s.historyList}>
                  {detail.history.map((h, i) => (
                    <li key={`${h.createdAt}-${i}`}>
                      <strong>{label(h.action)}</strong>
                      <span>{paymentDate(h.createdAt)} · {h.performedBy ?? "Customer / System"}</span>
                      {h.notes && <p>{h.notes}</p>}
                    </li>
                  ))}
                </ol>
              ) : (
                <p className={s.emptyHistory}>No verification activity yet.</p>
              )}
            </section>
          </div>
          <footer className={s.reviewFooter}>
            {loading && !caps ? (
              <p role="status">Checking payment review access…</p>
            ) : !caps?.canEdit ? (
              <p>View-only access. An authorized payment reviewer must record the decision.</p>
            ) : detail.status === "AWAITING_VERIFICATION" ? (
              <>
                {[
                  ["verify", "Verify payment"],
                  ["reject", "Decline payment"],
                  ["request-resubmission", "Request resubmission"],
                ].map(([value, text]) => (
                  <button
                    type="button"
                    key={value}
                    className={`${s.drawerAction} ${value === "verify" ? s.verifyAction : value === "reject" ? s.rejectAction : ""}`}
                    disabled={busy}
                    onClick={() => {
                      setChecked(checks.map(() => false));
                      setAction(value);
                    }}
                  >
                    {text}
                  </button>
                ))}
              </>
            ) : caps?.canEdit && detail.status === "VERIFIED" && ["CANCELLED", "REJECTED"].includes(detail.reservationStatus) ? (
              <button
                type="button"
                className={`${s.drawerAction} ${s.rejectAction}`}
                disabled={busy}
                onClick={() => {
                  setChecked(checks.map(() => false));
                  setAction("confirm-refund");
                }}
              >
                Record independently confirmed refund
              </button>
            ) : <span className={s.footerStatus}>No action is available for this payment.</span>}
          </footer>
        </Modal>
      )}
      {proofOpen && detail && (
        <Modal
          aria-labelledby="payment-proof-dialog-title"
          className={`${s.dialog} ${s.proofModal}`}
          onClose={closeProof}
          presentation="center"
        >
          <header className={s.proofModalHeader}>
            <div>
              <p className={s.reviewEyebrow}>Payment verification</p>
              <h2 id="payment-proof-dialog-title">Payment proof</h2>
              <p className={s.reviewReference}>{detail.reference}</p>
            </div>
            <button
              type="button"
              className={s.closeButton}
              onClick={closeProof}
              aria-label="Close payment proof"
            >
              Close
            </button>
          </header>
          <div className={s.proofViewer} aria-busy={proofLoading}>
            {proofLoading && <p role="status">Loading payment proof…</p>}
            {proofError && (
              <div className={s.proofError}>
                <p role="alert">{proofError}</p>
                <button type="button" onClick={retryProof}>Try again</button>
              </div>
            )}
            {proofAsset?.mime.startsWith("image/") && (
              <Image
                className={s.proofImage}
                src={proofAsset.url}
                alt={`Submitted payment proof for ${detail.reference}`}
                width={960}
                height={540}
                unoptimized
              />
            )}
            {proofAsset?.mime === "application/pdf" && (
              <iframe
                className={s.proofPdf}
                title={`Submitted payment proof PDF for ${detail.reference}`}
                sandbox="allow-same-origin"
                src={proofAsset.url}
              />
            )}
          </div>
        </Modal>
      )}
      {action && detail && (
        <Modal
          aria-labelledby="payment-decision-title"
          onClose={() => setAction("")}
          busy={busy}
          presentation="center"
          className={s.dialog}
        >
          <FormLayout onSubmit={decide}>
            <h2 id="payment-decision-title">{label(action)} payment</h2>
            {["verify", "confirm-refund"].includes(action) && (
              <>
                <p>
                  Check the actual company Bank / GCash transaction history
                  outside this application. These checkboxes do not prove funds
                  were received.
                </p>
                {(action === "confirm-refund"
                  ? [
                      "Correct customer refund destination",
                      "Actual refund completed in company records",
                      "Full verified transaction amount refunded",
                      "Matching refund transaction reference",
                      "Correct refund transaction date",
                      "Refund not previously recorded",
                    ]
                  : checks
                ).map((text, i) => (
                  <label className={s.check} key={text}>
                    <input
                      type="checkbox"
                      required
                      checked={checked[i]}
                      disabled={busy}
                      onChange={(e) =>
                        setChecked((values) =>
                          values.map((v, index) =>
                            index === i ? e.target.checked : v,
                          ),
                        )
                      }
                    />
                    {text} <RequiredMark />
                  </label>
                ))}
                {action === "confirm-refund" ? (
                  <label>
                    Refund transaction reference{" "}
                    <RequiredMark />
                    <input
                      name="refundReference"
                      required
                      minLength={3}
                      maxLength={120}
                      disabled={busy}
                    />
                  </label>
                ) : (
                  <label>
                    Amount independently received (PHP){" "}
                    <RequiredMark />
                    <input
                      type="number"
                      name="amount"
                      required
                      min="0.01"
                      step="0.01"
                      defaultValue={detail.submittedAmount}
                      disabled={busy}
                    />
                  </label>
                )}
              </>
            )}
            <label>
              {action === "verify"
                ? "Verification notes"
                : "Reason / instructions for customer"}{" "}
              <RequiredMark />
              <textarea
                name="notes"
                required
                minLength={3}
                maxLength={2000}
                rows={4}
                disabled={busy}
              />
            </label>
            {error && (
              <p role="alert" className={s.error}>
                {error}
              </p>
            )}
            <div className={s.actions}>
              <button
                type="button"
                disabled={busy}
                onClick={() => setAction("")}
              >
                Back
              </button>
              <button
                disabled={
                  busy ||
                  (["verify", "confirm-refund"].includes(action) &&
                    !checked.every(Boolean))
                }
              >
                {busy ? "Saving…" : "Confirm decision"}
              </button>
            </div>
          </FormLayout>
        </Modal>
      )}
    </>
  );
}
