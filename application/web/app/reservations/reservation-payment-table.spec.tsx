import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react";
import { ReservationPaymentTable } from "./reservation-payment-table";
import { reservationPaymentReviewHref } from "./payment-review-navigation";
import type { Booking } from "./types";
import type { PaymentQueueRow } from "./payment-types";

const booking: Booking = {
  id: "reservation-1",
  reference: "RSV-001",
  branchId: "branch-1",
  branchName: "Makati",
  roomName: "Meeting Room 1",
  status: "PENDING",
  startAt: "2026-12-24T01:00:00.000Z",
  endAt: "2026-12-24T02:00:00.000Z",
  purpose: "Meeting",
  customerName: "Test Customer",
  guestCount: 3,
  amount: 1500,
  paymentStatus: "UNPAID",
};

const payment: PaymentQueueRow = {
  id: "payment-1",
  reservationId: booking.id,
  reference: booking.reference,
  customerName: booking.customerName,
  branchName: booking.branchName,
  spaceName: booking.roomName ?? "",
  startAt: booking.startAt,
  totalAmount: booking.amount,
  paymentMethod: "BANK_TRANSFER",
  submittedAmount: 750,
  transactionReference: "BANK-REF-001",
  submittedAt: "2026-12-23T01:00:00.000Z",
  status: "AWAITING_VERIFICATION",
  needsReconciliation: false,
  total: 1,
};

const render = (overrides: Partial<Parameters<typeof ReservationPaymentTable>[0]> = {}) =>
  renderToStaticMarkup(
    <ReservationPaymentTable
      bookings={[booking]}
      payments={[payment]}
      paymentLoading={false}
      paymentError=""
      onOpenReservation={vi.fn()}
      onReviewPayment={vi.fn()}
      onRetryPayments={vi.fn()}
      {...overrides}
    />,
  );

function findReviewButton(node: ReactNode): ReactElement | undefined {
  let found: ReactElement | undefined;
  Children.forEach(node, (child) => {
    if (!found && isValidElement(child)) {
      const props = child.props as {
        children?: ReactNode;
        "aria-label"?: string;
      };
      if (
        child.type === "button" &&
        props["aria-label"]?.startsWith("Review payment for reservation ")
      ) {
        found = child;
      } else {
        found = findReviewButton(props.children ?? null);
      }
    }
  });
  return found;
}

describe("reservation and payment table", () => {
  it("shows reservation and submitted verification details in the same row", () => {
    const html = render();

    expect(html).toContain("RSV-001");
    expect(html).toContain("Test Customer");
    expect(html).toContain("Makati");
    expect(html).toContain("Meeting Room 1");
    expect(html).toContain("₱1,500.00");
    expect(html).toContain("BANK TRANSFER");
    expect(html).toContain("AWAITING VERIFICATION");
    expect(html).toContain("submitted of ₱1,500.00 due");
    expect(html).toContain("BANK-REF-001");
    expect(html).toContain("Submitted");
    expect(html).toContain('dateTime="2026-12-23T01:00:00.000Z"');
    expect(html).toContain("Review payment");
    expect(html).toContain('aria-label="Reservations and payment verification details"');
  });

  it("distinguishes no submission, loading, and retryable lookup errors", () => {
    expect(render({ payments: [] })).toContain("No submission on record");
    expect(render({ paymentLoading: true })).toContain(
      "Loading payment verification details",
    );
    const failed = render({ paymentError: "Unable to load payment records." });
    expect(failed).toContain('role="alert"');
    expect(failed).toContain("Retry");
    expect(failed).toContain("Unavailable");
  });

  it("keeps the reconciliation warning visible with payment details", () => {
    const html = render({
      payments: [{ ...payment, needsReconciliation: true }],
    });

    expect(html).toContain("Reconciliation required");
    expect(html).toContain("BANK-REF-001");
  });

  it("renders a clear empty reservation state", () => {
    expect(render({ bookings: [], payments: [] })).toContain(
      "No reservations match these filters.",
    );
  });

  it("opens payment review from the combined row on the unified list URL", () => {
    const navigate = vi.fn();
    const onReviewPayment = (paymentId: string) => {
      navigate(
        reservationPaymentReviewHref(
          "branchId=old-branch&status=PENDING&paymentId=old-payment",
          paymentId,
          "branch-1",
        ),
      );
    };
    const tree = ReservationPaymentTable({
      bookings: [booking],
      payments: [payment],
      paymentLoading: false,
      paymentError: "",
      onOpenReservation: vi.fn(),
      onReviewPayment,
      onRetryPayments: vi.fn(),
    });
    const button = findReviewButton(tree);

    expect(button).toBeDefined();
    (button?.props as { onClick: () => void }).onClick();
    expect(navigate).toHaveBeenCalledWith(
      "/reservations/list?branchId=branch-1&status=PENDING&paymentId=payment-1",
    );
  });
});
