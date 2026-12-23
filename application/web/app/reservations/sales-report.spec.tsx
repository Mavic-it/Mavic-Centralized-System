import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  SalesReportPanel,
  safeCsvCell,
  salesReportRange,
  salesReportPeriodLabel,
} from "./sales-report";
import type { SalesReportResponse } from "./types";

const report: SalesReportResponse = {
  period: "week",
  summary: {
    grossSales: 1200,
    refunds: 200,
    netSales: 1000,
    transactionCount: 2,
    paymentCount: 1,
    refundCount: 1,
    reservationCount: 1,
  },
  dailyBreakdown: [
    { date: "2026-12-21", grossSales: 1200, refunds: 200, netSales: 1000, transactionCount: 2 },
    { date: "2026-12-22", grossSales: 0, refunds: 0, netSales: 0, transactionCount: 0 },
  ],
  records: [
    {
      id: "payment-1",
      transactionType: "PAYMENT",
      reservationId: "reservation-1",
      reference: "RSV-1",
      transactionAt: "2026-12-22T02:00:00.000Z",
      branchName: "Makati",
      spaceName: "Meeting room",
      customerName: "Alex Santos",
      method: "GCASH",
      transactionReference: "TX-1",
      amount: 1200,
      reservationAmount: 1200,
      paymentStatus: "VERIFIED",
    },
  ],
  totalRecords: 2,
  page: 1,
  pageSize: 25,
};

describe("reservation sales report", () => {
  it("computes month, week and day bounds as exclusive-end Manila date ranges", () => {
    expect(salesReportRange("2026-12-22", "month")).toEqual({
      from: "2026-12-01",
      to: "2027-01-01",
    });
    expect(salesReportRange("2026-12-22", "week")).toEqual({
      from: "2026-12-21",
      to: "2026-12-28",
    });
    expect(salesReportRange("2026-12-22", "day")).toEqual({
      from: "2026-12-22",
      to: "2026-12-23",
    });
  });

  it("renders period controls, totals, transaction records and reservation drill-down", () => {
    const html = renderToStaticMarkup(
      <SalesReportPanel
        period="week"
        anchorDate="2026-12-22"
        report={report}
        loading={false}
        error=""
        onPeriodChange={vi.fn()}
        onAnchorDateChange={vi.fn()}
        onPageChange={vi.fn()}
        onOpenReservation={vi.fn()}
      />,
    );
    expect(html).toContain('aria-label="Sales report period"');
    expect(html).toContain('aria-pressed="true">Week</button>');
    expect(html).toContain("Gross receipts");
    expect(html).toContain("Net sales");
    expect(html).toContain("Sales records");
    expect(html).toContain("RSV-1");
    expect(html).toContain('aria-label="Open reservation RSV-1"');
    expect(html).toContain("Daily sales totals");
  });

  it("exposes loading and API failure states accessibly", () => {
    const base = {
      period: "day" as const,
      anchorDate: "2026-12-22",
      report: null,
      onPeriodChange: vi.fn(),
      onAnchorDateChange: vi.fn(),
      onPageChange: vi.fn(),
      onOpenReservation: vi.fn(),
    };
    const loading = renderToStaticMarkup(
      <SalesReportPanel {...base} loading={true} error="" />,
    );
    expect(loading).toContain('role="status" aria-busy="true"');
    const failure = renderToStaticMarkup(
      <SalesReportPanel {...base} loading={false} error="Report unavailable." />,
    );
    expect(failure).toContain('role="alert"');
    expect(failure).toContain("Report unavailable.");
  });

  it("protects exported string values from spreadsheet formulas", () => {
    expect(safeCsvCell("=HYPERLINK(\"https://example.invalid\")")).toBe(
      '"\'=HYPERLINK(""https://example.invalid"")"',
    );
    expect(safeCsvCell(-250)).toBe('"-250"');
  });

  it("formats the selected month and day labels consistently", () => {
    expect(salesReportPeriodLabel("2026-12-22", "month")).toContain("December 2026");
    expect(salesReportPeriodLabel("2026-12-22", "day")).toContain("Tuesday");
  });
});
