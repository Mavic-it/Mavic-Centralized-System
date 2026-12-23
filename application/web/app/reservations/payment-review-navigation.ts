export function reservationPaymentReviewHref(
  currentSearch: string,
  paymentId: string,
  branchId: string,
): string {
  const params = new URLSearchParams(currentSearch);
  params.set("paymentId", paymentId);

  if (branchId) params.set("branchId", branchId);
  else params.delete("branchId");

  return `/reservations/list?${params.toString()}`;
}
