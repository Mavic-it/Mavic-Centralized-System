import { paymentDate, paymentMoney, type PaymentQueueRow } from "./payment-types";
import type { Booking } from "./types";
import s from "./workspace.module.css";

type Props = {
  bookings: Booking[];
  payments: PaymentQueueRow[];
  paymentLoading: boolean;
  paymentError: string;
  onOpenReservation: (reservationId: string) => void;
  onReviewPayment: (paymentId: string) => void;
  onRetryPayments: () => void;
};

const label = (value: string) => value.replaceAll("_", " ");
const scheduleDate = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});
const scheduleTime = new Intl.DateTimeFormat("en-PH", {
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

function reservationSchedule(startAt: string, endAt: string) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const startDate = scheduleDate.format(start);
  const endDate = scheduleDate.format(end);

  return {
    start: `${startDate} · ${scheduleTime.format(start)}`,
    end:
      startDate === endDate
        ? scheduleTime.format(end)
        : `${endDate} · ${scheduleTime.format(end)}`,
  };
}

function statusClass(status: string) {
  return s[`status${status.replaceAll("_", "")}`] ?? s.statusNeutral;
}

export function ReservationPaymentTable({
  bookings,
  payments,
  paymentLoading,
  paymentError,
  onOpenReservation,
  onReviewPayment,
  onRetryPayments,
}: Props) {
  const paymentByReservation = new Map(
    payments.map((payment) => [payment.reservationId, payment]),
  );

  return (
    <>
      {paymentLoading && (
        <p role="status">Loading payment verification details…</p>
      )}
      {paymentError && (
        <p className={s.error} role="alert">
          Payment verification details are unavailable. {paymentError}{" "}
          <button type="button" onClick={onRetryPayments}>
            Retry
          </button>
        </p>
      )}
      <div
        className={s.reservationTableWrap}
        data-table-scroll=""
        role="region"
        aria-label="Reservations and payment verification details"
        tabIndex={0}
      >
        <table
          className={s.reservationPaymentTable}
          data-table-design="standard"
        >
          <thead>
            <tr>
              <th scope="col">Reservation</th>
              <th scope="col">Venue &amp; schedule</th>
              <th scope="col">Reservation total</th>
              <th scope="col">Payment verification</th>
            </tr>
          </thead>
          <tbody aria-busy={paymentLoading}>
            {bookings.map((booking) => {
              const payment = paymentByReservation.get(booking.id);
              const schedule = reservationSchedule(booking.startAt, booking.endAt);

              return (
                <tr key={booking.id}>
                  <td>
                    <div className={s.reservationTableCell}>
                      <button
                        type="button"
                        className={s.reservationTableLink}
                        onClick={() => onOpenReservation(booking.id)}
                        aria-label={`Open reservation ${booking.reference}`}
                      >
                        {booking.reference}
                      </button>
                      <strong>
                        {booking.customerName || "Customer not recorded"}
                      </strong>
                      {booking.source === "PUBLIC_PORTAL" && (
                        <small className={s.reservationSource}>
                          Client portal
                        </small>
                      )}
                    </div>
                  </td>
                  <td>
                    <div className={s.reservationTableCell}>
                      <strong>{booking.branchName}</strong>
                      <span className={s.reservationVenue}>
                        {booking.roomName ?? "Space unassigned"}
                      </span>
                      <span className={s.reservationSchedule}>
                        <time dateTime={booking.startAt}>{schedule.start}</time>
                        {" – "}
                        <time dateTime={booking.endAt}>{schedule.end}</time>
                      </span>
                      <small>{booking.purpose}</small>
                    </div>
                  </td>
                  <td>
                    <div className={s.reservationTotal}>
                      <strong>{paymentMoney(booking.amount)}</strong>
                      <span
                        className={`${s.badge} ${s.reservationStatusBadge} ${statusClass(booking.status)}`}
                      >
                        {label(booking.status)}
                      </span>
                    </div>
                  </td>
                  <td>
                    {paymentLoading ? (
                      <span>Loading…</span>
                    ) : paymentError ? (
                      <span>Unavailable</span>
                    ) : payment ? (
                      <div className={s.reservationTableCell}>
                        <div className={s.reservationPaymentAmount}>
                          <strong>
                            {paymentMoney(payment.submittedAmount)}
                          </strong>
                          <span>
                            submitted of {paymentMoney(payment.totalAmount)} due
                          </span>
                        </div>
                        <div className={s.reservationPaymentBadges}>
                          <span className={s.reservationPaymentMethod}>
                            {label(payment.paymentMethod)}
                          </span>
                          <span
                            className={`${s.badge} ${s.reservationPaymentBadge} ${statusClass(payment.status)}`}
                          >
                            {label(payment.status)}
                          </span>
                        </div>
                        <div className={s.reservationPaymentMeta}>
                          <small>
                            Ref. {payment.transactionReference || "—"}
                          </small>
                          <time dateTime={payment.submittedAt}>
                            Submitted {paymentDate(payment.submittedAt)}
                          </time>
                        </div>
                        {payment.needsReconciliation && (
                          <small className={s.reservationReconciliation}>
                            Reconciliation required
                          </small>
                        )}
                        <button
                          type="button"
                          className={s.reservationTableLink}
                          onClick={() => onReviewPayment(payment.id)}
                          aria-label={`Review payment for reservation ${booking.reference}`}
                        >
                          {payment.status === "AWAITING_VERIFICATION"
                            ? "Review payment"
                            : "View payment details"}
                        </button>
                      </div>
                    ) : (
                      <div className={s.reservationTableCell}>
                        <span
                          className={`${s.badge} ${s.reservationPaymentBadge} ${statusClass(booking.paymentStatus)}`}
                        >
                          {label(booking.paymentStatus)}
                        </span>
                        <small>No submission on record</small>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {!bookings.length && (
              <tr>
                <td colSpan={4}>No reservations match these filters.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
