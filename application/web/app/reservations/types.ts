export type Branch = { id: string; name: string };
export type Space = {
  imageData?: string | null;
  id: string;
  branchId: string;
  branchName: string;
  name: string;
  type: string;
  floor: string;
  capacity: number;
  description: string | null;
  hourlyRate: number;
  pricingModel?: "HOURLY" | "PACKAGE";
  packagePrice?: number;
  includedDurationMinutes?: number;
  extensionIntervalMinutes?: number;
  extensionPrice?: number;
  maxExtensionMinutes?: number;
  extensionsAllowed?: boolean;
  roomIds?: string[];
  bufferMinutes: number;
  status: string;
  isActive: boolean;
  publicBookable?: boolean;
};
export type Booking = {
  source?: 'INTERNAL' | 'PUBLIC_PORTAL';
  id: string;
  reference: string;
  branchId: string;
  branchName: string;
  roomName: string | null;
  status: string;
  startAt: string;
  endAt: string;
  purpose: string;
  customerName: string;
  guestCount: number;
  amount: number;
  paymentStatus: string;
  appointmentType?: string;
};
export type Appointment = {
  id: string;
  reference: string;
  branchId: string;
  branchName: string;
  appointmentType: string;
  status: string;
  startAt: string;
  endAt: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  visitorCount: number;
  roomName: string | null;
  notes: string | null;
  source: string;
};
export type ReservationQuote = {
  amount: number;
  pricingModel: "HOURLY" | "PACKAGE";
  durationMinutes: number;
  includedDurationMinutes: number;
  extensionDurationMinutes: number;
  baseAmount: number;
  extensionAmount: number;
  totalAmount: number;
  currency: "PHP";
};
export type SalesReportPeriod = "month" | "week" | "day";
export type SalesReportRecord = {
  id: string;
  transactionType: "PAYMENT" | "REFUND";
  reservationId: string;
  reference: string | null;
  transactionAt: string;
  branchName: string;
  spaceName: string | null;
  customerName: string | null;
  method: string;
  transactionReference: string | null;
  amount: number;
  reservationAmount: number;
  paymentStatus: string;
};
export type SalesReportResponse = {
  period: SalesReportPeriod;
  summary: {
    grossSales: number;
    refunds: number;
    netSales: number;
    transactionCount: number;
    paymentCount: number;
    refundCount: number;
    reservationCount: number;
  };
  dailyBreakdown: {
    date: string;
    grossSales: number;
    refunds: number;
    netSales: number;
    transactionCount: number;
  }[];
  records: SalesReportRecord[];
  totalRecords: number;
  page: number;
  pageSize: number;
};
export type Summary = {
  today: number;
  upcoming: number;
  pending: number;
  awaitingPaymentVerification: number;
  checkedIn: number;
  completed: number;
  availableSpaces: number;
};
export type Page<T> = {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
};
export type Detail = {
  record: Record<string, unknown>;
  events: { action: string; reason: string | null; createdAt: string }[];
  payments: { amount: number; method: string; createdAt: string }[];
  customerHistory: {reference:string;status:string;startAt:string}[];
};

export async function reservationRequest<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(`/api/reservations${path}`, {
    credentials: "same-origin",
    cache: "no-store",
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const body = await response
    .json()
    .catch(() => ({ message: "Unable to read the server response." }));
  if (!response.ok)
    throw new Error(
      Array.isArray(body.message)
        ? body.message.join(" ")
        : (body.message ?? "Request failed."),
    );
  return body as T;
}
export const qs = (values: Record<string, string | number | undefined>) => {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([k, v]) => {
    if (v !== undefined && v !== "") params.set(k, String(v));
  });
  return `?${params}`;
};
