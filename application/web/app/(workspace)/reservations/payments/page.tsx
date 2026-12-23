import { redirect } from "next/navigation";

type SearchParams = Promise<{
  branchId?: string | string[];
  paymentId?: string | string[];
}>;

export function legacyPaymentsRedirectUrl(
  branchId: string | string[] | undefined,
  paymentId?: string | string[] | undefined,
): string {
  const query = new URLSearchParams();
  const addIfValid = (key: string, value: string | string[] | undefined) => {
    const candidate = typeof value === "string" ? value.trim() : "";
    if (
      candidate.length > 0 &&
      candidate.length <= 100 &&
      !/[\u0000-\u001f\u007f]/.test(candidate)
    ) {
      query.set(key, candidate);
    }
  };
  addIfValid("branchId", branchId);
  addIfValid("paymentId", paymentId);

  const search = query.toString();
  return `/reservations/list${search ? `?${search}` : ""}`;
}

export default async function Page({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const { branchId, paymentId } = await searchParams;
  redirect(legacyPaymentsRedirectUrl(branchId, paymentId));
}
