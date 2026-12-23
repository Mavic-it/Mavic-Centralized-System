import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import type {
  SalesReportPeriod,
  SalesReportRecord,
  SalesReportResponse,
} from "./types";
import s from "./sales-report.module.css";

const dayString = (value: Date) => value.toISOString().slice(0, 10);
const shiftDays = (value: string, amount: number) => {
  const date = new Date(`${value}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + amount);
  return dayString(date);
};
const todayInManila = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const dateLabel = (value: string, options: Intl.DateTimeFormatOptions = {}) =>
  new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    ...options,
  }).format(new Date(`${value}T12:00:00+08:00`));
const money = (value: number) =>
  new Intl.NumberFormat("en-PH", {
    style: "currency",
    currency: "PHP",
  }).format(value);
const transactionDateTime = (value: string) => {
  const date = new Date(value);
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
};

export function salesReportRange(anchorDate: string, period: SalesReportPeriod) {
  if (period === "month") {
    const start = `${anchorDate.slice(0, 7)}-01`;
    const date = new Date(`${start}T00:00:00Z`);
    date.setUTCMonth(date.getUTCMonth() + 1);
    return { from: start, to: dayString(date) };
  }
  if (period === "week") {
    const weekday = new Date(`${anchorDate}T00:00:00Z`).getUTCDay();
    const start = shiftDays(anchorDate, -((weekday + 6) % 7));
    return { from: start, to: shiftDays(start, 7) };
  }
  return { from: anchorDate, to: shiftDays(anchorDate, 1) };
}

export function shiftSalesReportDate(
  anchorDate: string,
  period: SalesReportPeriod,
  direction: -1 | 1,
) {
  if (period !== "month") return shiftDays(anchorDate, direction * (period === "week" ? 7 : 1));
  const date = new Date(`${anchorDate.slice(0, 7)}-01T00:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + direction);
  return dayString(date);
}

export function salesReportPeriodLabel(anchorDate: string, period: SalesReportPeriod) {
  if (period === "month")
    return dateLabel(`${anchorDate.slice(0, 7)}-01`, { month: "long", day: undefined });
  const range = salesReportRange(anchorDate, period);
  if (period === "day") return dateLabel(range.from, { weekday: "long" });
  return `${dateLabel(range.from, { month: "short" })} – ${dateLabel(shiftDays(range.to, -1), { month: "short" })}`;
}

export function safeCsvCell(value: string | number | null | undefined) {
  const text = String(value ?? "");
  const safe = typeof value === "string" && /^[\s\u200B]*[=+\-@]/u.test(text)
    ? `'${text}`
    : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

type Props = {
  period: SalesReportPeriod;
  anchorDate: string;
  report: SalesReportResponse | null;
  loading: boolean;
  error: string;
  onPeriodChange: (period: SalesReportPeriod) => void;
  onAnchorDateChange: (date: string) => void;
  onPageChange: (page: number) => void;
  onOpenReservation: (reservationId: string) => void;
};

export function SalesReportPanel({
  period,
  anchorDate,
  report,
  loading,
  error,
  onPeriodChange,
  onAnchorDateChange,
  onPageChange,
  onOpenReservation,
}: Props) {
  const label = salesReportPeriodLabel(anchorDate, period);
  const records = report?.records ?? [];
  const totalPages = report ? Math.max(1, Math.ceil(report.totalRecords / report.pageSize)) : 1;

  function exportCurrentPage() {
    if (!report?.records.length) return;
    const header = [
      "Transaction date",
      "Type",
      "Reservation reference",
      "Customer",
      "Branch",
      "Space",
      "Method",
      "Transaction reference",
      "Amount",
    ];
    const lines = report.records.map((record) => [
      record.transactionAt,
      record.transactionType === "PAYMENT" ? "Payment" : "Refund",
      record.reference ?? record.reservationId,
      record.customerName,
      record.branchName,
      record.spaceName,
      record.method,
      record.transactionReference,
      record.amount,
    ].map(safeCsvCell).join(","));
    const blob = new Blob([[header.map(safeCsvCell).join(","), ...lines].join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `reservation-sales-${period}-${anchorDate}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function recordRow(record: SalesReportRecord) {
    const reference = record.reference ?? record.reservationId;
    return (
      <tr key={`${record.transactionType}:${record.id}`}>
        <td>{transactionDateTime(record.transactionAt)}</td>
        <td>{record.transactionType === "PAYMENT" ? "Payment" : "Refund"}</td>
        <td>
          <button
            className={s.recordLink}
            type="button"
            aria-label={`Open reservation ${reference}`}
            onClick={() => onOpenReservation(record.reservationId)}
          >
            {reference}
          </button>
        </td>
        <td>{record.customerName || "Customer not recorded"}</td>
        <td>{record.branchName}</td>
        <td>{record.spaceName || "Space unassigned"}</td>
        <td>{record.method}</td>
        <td>{record.transactionReference || "—"}</td>
        <td className={record.amount < 0 ? s.refundAmount : undefined}>{money(record.amount)}</td>
      </tr>
    );
  }

  return (
    <section className={s.panel} aria-labelledby="sales-report-heading">
      <div className={s.heading}>
        <div>
          <h2 id="sales-report-heading">Sales report</h2>
          <p>Recorded payments and refunds, grouped by transaction date in Philippine Time.</p>
        </div>
        <button
          className={s.exportButton}
          type="button"
          onClick={exportCurrentPage}
          disabled={loading || records.length === 0}
        >
          <Download size={16} aria-hidden="true" /> Export visible records
        </button>
      </div>

      <div className={s.periodControls}>
        <div className={s.periodChoices} role="group" aria-label="Sales report period">
          {(["month", "week", "day"] as SalesReportPeriod[]).map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={period === value}
              onClick={() => onPeriodChange(value)}
            >
              {value[0].toUpperCase() + value.slice(1)}
            </button>
          ))}
        </div>
        <div className={s.periodNavigation}>
          <button
            className={s.iconButton}
            type="button"
            aria-label={`Previous ${period}`}
            onClick={() => onAnchorDateChange(shiftSalesReportDate(anchorDate, period, -1))}
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <strong aria-live="polite">{label}</strong>
          <button
            className={s.iconButton}
            type="button"
            aria-label={`Next ${period}`}
            onClick={() => onAnchorDateChange(shiftSalesReportDate(anchorDate, period, 1))}
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
          <label className={s.datePicker}>
            <span className={s.srOnly}>{period === "month" ? "Choose report month" : "Choose report date"}</span>
            <input
              type={period === "month" ? "month" : "date"}
              value={period === "month" ? anchorDate.slice(0, 7) : anchorDate}
              onChange={(event) => {
                const value = event.target.value;
                if (value) onAnchorDateChange(period === "month" ? `${value}-01` : value);
              }}
            />
          </label>
          <button
            className={s.currentButton}
            type="button"
            onClick={() => onAnchorDateChange(todayInManila())}
          >
            Current {period}
          </button>
        </div>
      </div>

      {loading ? (
        <p className={s.status} role="status" aria-busy="true">Loading sales report…</p>
      ) : error ? (
        <p className={s.error} role="alert">{error}</p>
      ) : report ? (
        <>
          <div className={s.summary}>
            <article className={s.summaryCard}><span>Gross receipts</span><strong>{money(report.summary.grossSales)}</strong><small>{report.summary.paymentCount} payments</small></article>
            <article className={s.summaryCard}><span>Refunds</span><strong>{money(report.summary.refunds)}</strong><small>{report.summary.refundCount} refunds</small></article>
            <article className={s.summaryCard}><span>Net sales</span><strong>{money(report.summary.netSales)}</strong><small>{report.summary.reservationCount} reservations</small></article>
            <article className={s.summaryCard}><span>Transactions</span><strong>{report.summary.transactionCount}</strong><small>Payments and refunds</small></article>
          </div>

          {report.dailyBreakdown.length > 1 && (
            <div className={s.breakdownWrap} data-table-scroll>
              <table className={s.breakdown} data-table-design="standard">
                <caption>Daily sales totals for {label}</caption>
                <thead><tr><th scope="col">Date</th><th scope="col">Gross receipts</th><th scope="col">Refunds</th><th scope="col">Net sales</th><th scope="col">Transactions</th></tr></thead>
                <tbody>{report.dailyBreakdown.map((item) => (
                  <tr key={item.date}>
                    <th scope="row">{dateLabel(item.date, { weekday: "short" })}</th>
                    <td>{money(item.grossSales)}</td>
                    <td>{money(item.refunds)}</td>
                    <td>{money(item.netSales)}</td>
                    <td>{item.transactionCount}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          )}

          <div className={s.recordsHeading}>
            <h3>Sales records</h3>
            <span>{report.totalRecords} transactions</span>
          </div>
          {records.length ? (
            <div className={s.recordsWrap} data-table-scroll>
              <table className={s.records} data-table-design="standard">
                <caption className={s.srOnly}>Payment and refund transactions for {label}</caption>
                <thead><tr><th scope="col">Recorded date</th><th scope="col">Type</th><th scope="col">Reservation</th><th scope="col">Customer</th><th scope="col">Branch</th><th scope="col">Space</th><th scope="col">Method</th><th scope="col">Transaction reference</th><th scope="col">Amount</th></tr></thead>
                <tbody>{records.map(recordRow)}</tbody>
              </table>
            </div>
          ) : (
            <p className={s.empty}>No payment or refund records for this period.</p>
          )}

          {report.totalRecords > report.pageSize && (
            <nav className={s.pagination} aria-label="Sales records pages">
              <span>Page {report.page} of {totalPages}</span>
              <button type="button" disabled={report.page <= 1 || loading} onClick={() => onPageChange(report.page - 1)}>Previous</button>
              <button type="button" disabled={report.page >= totalPages || loading} onClick={() => onPageChange(report.page + 1)}>Next</button>
            </nav>
          )}
        </>
      ) : (
        <p className={s.empty}>Sales report data is not available.</p>
      )}
    </section>
  );
}
