"use client";
import { FormLayout } from "@/app/components/ui/form-layout";
import { inquirySchema } from '../inquiries/contracts';

import {
  loadWorkspaceBranchAccess,
  type WorkspaceBranchAccess,
} from "../lib/branch-access";
import { PageHeading, PageHeader } from "../components/page-heading";
import { FieldLabel } from "../components/field-label";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  BadgeCheck,
  ChartNoAxesCombined,
  CalendarDays,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock3,
  DoorOpen,
  Download,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  X,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { Modal as AppModal } from "../components/ui/modal";
import { useWorkspaceRole } from "../components/workspace-role-context";
import { notifyError, notifySuccess } from "../lib/notifications";
import { replaceWorkspaceSearchParams } from "../lib/replace-workspace-search-params";
import { scheduleDebouncedSearch } from "../lib/schedule-debounced-search";
import {
  reservationRequest,
  qs,
  type Booking,
  type Appointment,
  type Branch,
  type Detail,
  type Page,
  type ReservationQuote,
  type SalesReportPeriod,
  type SalesReportResponse,
  type Space,
  type Summary,
} from "./types";
import s from "./workspace.module.css";
import { Skeleton } from "../components/loading-ui";
import { ReservationDetailSkeleton, ReservationSectionSkeleton } from "./reservation-skeleton";
import { SpaceImageInput } from "./space-image-input";
import { SpaceGallery } from "./space-gallery";
import { PaymentAccountSettings } from "./payment-account-settings";
import { PaymentVerificationPanel } from "./payment-verification-panel";
import { ReservationPaymentTable } from "./reservation-payment-table";
import type { PaymentQueueRow } from "./payment-types";
import { reservationPaymentReviewHref } from "./payment-review-navigation";
import { SalesReportPanel, salesReportRange } from "./sales-report";

type Section = "calendar" | "list" | "spaces" | "reports" | "settings";
type CalendarView = "month" | "week" | "day";
type ReservationType = "ALL" | "OCULAR" | "VISIT" | "MEETING" | "COWORKING" | "PRIVATE" | "OTHER";
const reservationTypes: Exclude<ReservationType, "ALL">[] = [
  "OCULAR", "VISIT", "MEETING", "COWORKING", "PRIVATE", "OTHER",
];
const sections: { key: Section; label: string; href: string }[] = [
  { key: "calendar", label: "Reservation calendar", href: "/reservations" },
  { key: "list", label: "All reservations", href: "/reservations/list" },
  {
    key: "spaces",
    label: "Spaces & availability",
    href: "/reservations/spaces",
  },
  { key: "reports", label: "Reports", href: "/reservations/reports" },
  { key: "settings", label: "Settings", href: "/reservations/settings" },
];
export const reservationNavigationSections = sections;
const emptySummary: Summary = {
  today: 0,
  upcoming: 0,
  pending: 0,
  awaitingPaymentVerification: 0,
  checkedIn: 0,
  completed: 0,
  availableSpaces: 0,
};
const day = (date: Date) => date.toISOString().slice(0, 10);
const isCalendarDate = (value: string | null): value is string =>
  Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && day(new Date(`${value}T00:00:00Z`)) === value);
const move = (value: string, days: number) => {
  const d = new Date(`${value}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return day(d);
};
const localDay = (value: string) => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
};
const dateLabel = (
  value: string,
  opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) =>
  new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Manila", ...opts }).format(
    new Date(value),
  );
const timeLabel = (value: string) =>
  dateLabel(value, { hour: "numeric", minute: "2-digit" });
const money = (value: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(
    Number(value) || 0,
  );
const manilaIso = (date: string, time: string) => `${date}T${time}:00+08:00`;
const statusLabel = (value: string) =>
  value
    .replaceAll("_", " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .replace(/\bRejected\b/g, "Declined")
    .replace(/\bReject\b/g, "Decline");
const statusClass = (value: string) =>
  s[`status${value.replaceAll("_", "")}`] ?? s.statusNeutral;
const purposeClass = (purpose: string) => {
  const value = purpose.toLowerCase();
  const category =
    value.includes("ocular") || value.includes("eye")
      ? "Ocular"
      : value.includes("visit") || value.includes("inquir")
        ? "Visit"
        : value.includes("meeting")
          ? "Meeting"
          : value.includes("cowork")
            ? "Coworking"
            : value.includes("private")
              ? "Private"
              : "Other";
  return s[`purpose${category}`];
};
const weekdayOptions = [
  { value: 1, label: "Monday" },
  { value: 2, label: "Tuesday" },
  { value: 3, label: "Wednesday" },
  { value: 4, label: "Thursday" },
  { value: 5, label: "Friday" },
  { value: 6, label: "Saturday" },
  { value: 7, label: "Sunday" },
];
const purposeTypeFor = (purpose: string) => {
  const value = purpose.trim().toLowerCase();
  if (!value) return "";
  if (value.includes("ocular") || value.includes("eye")) return "OCULAR";
  if (value.includes("visit") || value.includes("inquir")) return "VISIT";
  if (value.includes("meeting")) return "MEETING";
  if (value.includes("cowork")) return "COWORKING";
  if (value.includes("private")) return "PRIVATE";
  return "OTHER";
};
const purposeLabels: Record<string, string> = {
  OCULAR: "Ocular",
  VISIT: "Visit",
  MEETING: "Meeting",
  COWORKING: "Coworking",
  PRIVATE: "Private",
};

function Modal({
  title,
  onClose,
  children,
  className,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <AppModal
      onClose={onClose}
      presentation="drawer"
      aria-label={title}
      className={`${s.drawerModal} ${className ?? ""}`}
    >
      <header data-drawer-header="" className={s.dialogHeader}>
        <h2>{title}</h2>
        <button
          type="button"
          className={s.iconButton}
          onClick={onClose}
          aria-label="Close dialog"
        >
          <X size={18} />
        </button>
      </header>
      {children}
    </AppModal>
  );
}

export function BookingCalendar({
  date,
  view,
  items,
  onSelect,
  onCreate,
  selectedDate,
  onDateSelect,
  showBranch,
}: {
  date: string;
  view: CalendarView;
  items: Booking[];
  onSelect: (id: string) => void;
  onCreate: (date: string) => void;
  selectedDate: string;
  onDateSelect: (date: string) => void;
  showBranch: boolean;
}) {
  const [openDay, setOpenDay] = useState<string | null>(null);
  const first = useMemo(() => {
    const d = new Date(`${date}T00:00:00Z`);
    if (view === "month") {
      d.setUTCDate(1);
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    }
    if (view === "week")
      d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return day(d);
  }, [date, view]);
  const count = view === "month" ? 42 : view === "week" ? 7 : 1;
  const dates = Array.from({ length: count }, (_, i) => move(first, i));
  return (
    <div
      className={`${s.calendar} ${view === "day" ? s.dayCalendar : ""}`}
      role="region"
      aria-label={`${view} reservation calendar`}
    >
      {view !== "day" && (
        <div className={s.weekdays}>
          {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((x) => (
            <span key={x}>{x}</span>
          ))}
        </div>
      )}
      <div className={s.days}>
        {dates.map((d) => {
          const bookings = items.filter((item) => localDay(item.startAt) === d);
          return (
            <section
              key={d}
              className={`${s.dayCell} ${d === localDay(new Date().toISOString()) ? s.today : ""} ${d === selectedDate ? s.selectedDay : ""} ${view === "month" && d.slice(0, 7) !== date.slice(0, 7) ? s.outside : ""}`}
              aria-label={dateLabel(manilaIso(d, "12:00"), {
                weekday: "long",
                month: "long",
                day: "numeric",
              })}
            >
              <div className={s.dayHead}>
                <button
                  type="button"
                  className={s.dayNumber}
                  aria-label={bookings.length
                    ? `View ${bookings.length} bookings on ${dateLabel(manilaIso(d, "12:00"), { weekday: "long", month: "long", day: "numeric" })}`
                    : `Create a reservation on ${dateLabel(manilaIso(d, "12:00"), { weekday: "long", month: "long", day: "numeric" })}`}
                  aria-pressed={d === selectedDate}
                  onClick={() => {
                    onDateSelect(d);
                    if (bookings.length) setOpenDay(d);
                    else onCreate(d);
                  }}
                >
                  {Number(d.slice(-2))}
                </button>
                <button
                  type="button"
                  onClick={() => onCreate(d)}
                  aria-label={`Create reservation on ${d}`}
                  title="Create reservation"
                >
                  <Plus size={15} />
                </button>
              </div>
              <button
                type="button"
                className={s.dayCreateArea}
                onClick={() => {
                  onDateSelect(d);
                  if (bookings.length) setOpenDay(d);
                  else onCreate(d);
                }}
                aria-label={bookings.length
                  ? `View all ${bookings.length} bookings on ${dateLabel(manilaIso(d, "12:00"), { weekday: "long", month: "long", day: "numeric" })}`
                  : `Create reservation on ${dateLabel(manilaIso(d, "12:00"), { weekday: "long", month: "long", day: "numeric" })}`}
                title={bookings.length ? "View bookings for this day" : "Create reservation on this day"}
              />
              {bookings.slice(0, view === "month" ? 3 : 30).map((b) => (
                <button
                  type="button"
                  key={b.id}
                  className={`${s.event} ${statusClass(b.status)} ${purposeClass(b.purpose)}`}
                  onClick={() => onSelect(b.id)}
                  title={`${b.customerName} · ${b.purpose} · ${b.roomName ?? "Space unassigned"}${showBranch ? ` · ${b.branchName}` : ""} · ${statusLabel(b.status)}`}
                >
                  <span className={s.eventTime}>
                    {timeLabel(b.startAt)} – {timeLabel(b.endAt)}
                  </span>
                  <strong className={s.eventPurpose}>{b.purpose}</strong>
                  <span className={s.eventName}>
                    {b.customerName || "Unnamed customer"}
                  </span>
                  {showBranch && (
                    <span className={s.eventBranch}>{b.branchName}</span>
                  )}
                  <small>{statusLabel(b.status)}</small>
                </button>
              ))}
              {view === "month" && bookings.length > 3 && (
                <button
                  type="button"
                  className={s.more}
                  aria-haspopup="dialog"
                  aria-label={`Show all ${bookings.length} bookings on ${dateLabel(manilaIso(d, "12:00"), { weekday: "long", month: "long", day: "numeric" })}`}
                  onClick={() => setOpenDay(d)}
                >
                  +{bookings.length - 3} more
                </button>
              )}
            </section>
          );
        })}
      </div>
      {openDay && (
        <Modal
          title={`Bookings · ${dateLabel(manilaIso(openDay, "12:00"), { weekday: "long", month: "long", day: "numeric", year: "numeric" })}`}
          onClose={() => setOpenDay(null)}
          className={s.dayBookingsDrawer}
        >
          <div className={s.dayBookingsSummary}>
            {items.filter((item) => localDay(item.startAt) === openDay).length} reservations on this day
          </div>
          <div className={s.dayBookingsList}>
            {items
              .filter((item) => localDay(item.startAt) === openDay)
              .sort((a, b) => a.startAt.localeCompare(b.startAt))
              .map((booking) => (
                <button
                  type="button"
                  key={booking.id}
                  className={`${s.dayBooking} ${statusClass(booking.status)} ${purposeClass(booking.purpose)}`}
                  onClick={() => {
                    setOpenDay(null);
                    onSelect(booking.id);
                  }}
                  aria-label={`${timeLabel(booking.startAt)} to ${timeLabel(booking.endAt)}, ${booking.customerName || "Unnamed customer"}, ${booking.purpose}, ${statusLabel(booking.status)}`}
                >
                  <span className={s.dayBookingTime}>
                    {timeLabel(booking.startAt)} – {timeLabel(booking.endAt)}
                  </span>
                  <strong>{booking.customerName || "Unnamed customer"}</strong>
                  <span>{booking.purpose}</span>
                  <span>{booking.roomName ?? "No space assigned"}</span>
                  {showBranch && <span>{booking.branchName}</span>}
                  <span className={s.dayBookingStatus}>{statusLabel(booking.status)}</span>
                </button>
              ))}
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function ReservationsWorkspace({
  section,
}: {
  section: Section;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = searchParams.toString();
  const role = useWorkspaceRole();
  const canManage =
    role === "SUPER_ADMIN" || role === "HR_ADMIN" || role === "BRANCH_MANAGER";
  const [settingsAccess,setSettingsAccess]=useState(false);
  useEffect(()=>{fetch("/api/auth/me",{cache:"no-store"}).then(r=>r.json()).then((u:{grantedPermissionKeys?:string[]})=>setSettingsAccess(u.grantedPermissionKeys?.includes("operations.reservations.settings")??false)).catch(()=>{});},[]);
  const [branchAccess, setBranchAccess] =
    useState<WorkspaceBranchAccess | null>(null);
  const [branches, setBranches] = useState<Branch[]>([]),
    [spaces, setSpaces] = useState<Space[]>([]);
  const [branchId, setBranchId] = useState(searchParams.get("branchId") ?? ""),
    [status, setStatus] = useState(searchParams.get("status") ?? ""),
    [search, setSearch] = useState(""),
    [appliedSearch, setAppliedSearch] = useState("");
  const [date, setDateState] = useState(() => {
    const requestedDate = searchParams.get("date");
    return isCalendarDate(requestedDate)
      ? requestedDate
      : localDay(new Date().toISOString());
  });
  const [view, setViewState] = useState<CalendarView>(() => {
    const requestedView = searchParams.get("calendarView");
    return requestedView === "week" || requestedView === "day"
      ? requestedView
      : "month";
  });
  const [calendarType, setCalendarType] = useState<ReservationType>("ALL");
  const [rangeStart, setRangeStart] = useState(
    () =>
      searchParams.get("from") ?? move(localDay(new Date().toISOString()), -30),
  );
  const [rangeEnd, setRangeEnd] = useState(
    () =>
      searchParams.get("to") ?? move(localDay(new Date().toISOString()), 60),
  );
  const [page, setPage] = useState(1),
    [bookings, setBookings] = useState<Page<Booking>>({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });
  const [paymentLookup, setPaymentLookup] = useState<{
    key: string;
    rows: PaymentQueueRow[];
    loading: boolean;
    error: string;
  }>({ key: "", rows: [], loading: true, error: "" });
  const [paymentRefresh, setPaymentRefresh] = useState(0);
  const paymentLookupKey = JSON.stringify([
    branchId,
    bookings.items.map((booking) => booking.id),
    paymentRefresh,
  ]);
  const currentPaymentLookup = !bookings.items.length
    ? { key: paymentLookupKey, rows: [], loading: false, error: "" }
    : paymentLookup.key === paymentLookupKey
      ? paymentLookup
      : { key: paymentLookupKey, rows: [], loading: true, error: "" };
  const [summary, setSummary] = useState<Summary>(emptySummary),
    [reports, setReports] = useState<Record<string, unknown>[]>([]);
  const [salesReportPeriod, setSalesReportPeriod] = useState<SalesReportPeriod>("month");
  const [salesReportDate, setSalesReportDate] = useState(() => localDay(new Date().toISOString()));
  const [salesReportPage, setSalesReportPage] = useState(1);
  const [salesReport, setSalesReport] = useState<SalesReportResponse | null>(null);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const calendarBookings = useMemo(() => {
    const visibleAppointments = status ? appointments.filter((appointment) => appointment.status === status) : appointments;
    const combined = [...bookings.items, ...visibleAppointments.map((appointment): Booking => ({
      id: `appointment:${appointment.id}`, reference: appointment.reference,
      branchId: appointment.branchId, branchName: appointment.branchName,
      roomName: appointment.roomName, status: appointment.status,
      startAt: appointment.startAt, endAt: appointment.endAt,
      purpose: appointment.appointmentType.replaceAll("_", " "),
      appointmentType: appointment.appointmentType, customerName: appointment.customerName,
      guestCount: appointment.visitorCount, amount: 0, paymentStatus: "UNPAID",
    }))];
    return calendarType === "ALL" ? combined : combined.filter((booking) => purposeTypeFor(booking.purpose) === calendarType);
  }, [bookings.items, appointments, calendarType, status]);
  const [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const [createDate, setCreateDate] = useState<string | null>(null),
    [editingBooking, setEditingBooking] = useState(false),
    [editingId, setEditingId] = useState<string | null>(null),
    [reasonAction, setReasonAction] = useState<string | null>(null),
    [reasonDraft, setReasonDraft] = useState("");
  const detailId = searchParams.get("reservationId");
  const appointmentId = searchParams.get("appointmentId");
  const [appointmentDetail, setAppointmentDetail] = useState<{ id: string; record: Record<string, unknown>; events: { action: string; reason?: string | null; createdAt: string }[] } | null>(null);
  const [loadedDetail, setLoadedDetail] = useState<{
    id: string;
    value: Detail;
  } | null>(null);
  const detail = loadedDetail?.id === detailId ? loadedDetail.value : null;
  function setDetail(value: Detail | null) {
    setLoadedDetail(value && detailId ? { id: detailId, value } : null);
  }
  const [spaceImageProcessing, setSpaceImageProcessing] = useState(false);
  const [spaceDialog, setSpaceDialog] = useState(false),
    [editingSpace, setEditingSpace] = useState<Space | null>(null),
    [blockSpace, setBlockSpace] = useState<Space | null>(null),
    [spacePricingModel, setSpacePricingModel] = useState<"HOURLY" | "PACKAGE">("HOURLY"),
    [spaceType, setSpaceType] = useState("MEETING_ROOM"),
    [spaceBranchId, setSpaceBranchId] = useState(""),
    [settings, setSettings] = useState({
      autoConfirm: false,
      minAdvanceMinutes: 0,
      maxAdvanceDays: 365,
      defaultDurationMinutes: 60,
      openTime: "07:00",
      closeTime: "19:00",
      allowedDays: [1, 2, 3, 4, 5, 6],
    });
  const [busy, setBusy] = useState(false),
    [refresh, setRefresh] = useState(0),
    [review, setReview] = useState(false);
  const [purposeType, setPurposeType] = useState("");
  const [draftQuote, setDraftQuote] = useState<{ key: string; value: ReservationQuote } | null>(null);
  const [draftQuoteError, setDraftQuoteError] = useState<{ key: string; message: string } | null>(null);
  const [draft, setDraft] = useState({
    branchId: "",
    roomId: "",
    date: "",
    start: "09:00",
    end: "10:00",
    guestCount: "1",
    purpose: "",
    customerName: "",
    customerEmail: "",
    customerPhone: "",
    companyName: "",
    specialRequests: "",
    notes: "",
  });
  const [conversionInquiryId,setConversionInquiryId] = useState<string | undefined>();
  const [conversionRequestKey,setConversionRequestKey] = useState<string | undefined>();
  const conversionSourceId=searchParams.get('inquiryId');
  useEffect(() => {
    const inquiryId=conversionSourceId;
    if(!inquiryId)return;
    let active=true;
    fetch(`/api/inquiries/${encodeURIComponent(inquiryId)}`,{cache:'no-store',credentials:'same-origin'})
      .then(async response=>{if(!response.ok)throw new Error('Inquiry conversion is unavailable.');return response.json();})
      .then(data=>{
        if(!active)return;
        const r=inquirySchema.parse(data.record);
        if(!r||typeof r.clientName!=='string'||typeof r.branchId!=='string')throw new Error('Invalid inquiry data.');
        const selected=r.preferredBranchIds?.[0]??r.branchId;
        setBranchId(selected);
        setConversionInquiryId(inquiryId);
        setConversionRequestKey(crypto.randomUUID());
        setDraft(d=>({...d,branchId:selected,roomId:'',date:r.preferredStart?localDay(r.preferredStart):localDay(new Date().toISOString()),start:r.preferredStart?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(r.preferredStart)):d.start,end:r.preferredEnd?new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Manila',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(r.preferredEnd)):d.end,guestCount:String(r.pax??1),customerName:r.clientName,customerEmail:r.client?.email??'',customerPhone:r.client?.phone??'',companyName:r.client?.companyName??'',specialRequests:r.requirements??'',purpose:r.description||'Reservation from inquiry',notes:`Inquiry ${r.reference}`}));
        setCreateDate('inquiry');setReview(false);
      }).catch(()=>{if(active)setError('Could not prepare this inquiry. Return to Inquiries and retry.');});
    return ()=>{active=false;};
  },[conversionSourceId]);
  const showError = (message: string) => {
    setError(message);
    notifyError(message);
  };

  function setDate(nextDate: string) {
    setDateState(nextDate);
    const today = localDay(new Date().toISOString());
    replaceWorkspaceSearchParams({ date: nextDate === today ? null : nextDate });
  }

  function setView(nextView: CalendarView) {
    setViewState(nextView);
    replaceWorkspaceSearchParams({
      calendarView: nextView === "month" ? null : nextView,
    });
  }

  function setDetailId(nextId: string | null) {
    replaceWorkspaceSearchParams({ reservationId: nextId });
  }

  useEffect(() => {
    if (!detailId) return;
    let active = true;
    reservationRequest<Detail>(`/${encodeURIComponent(detailId)}`)
      .then((nextDetail) => {
        if (active) setLoadedDetail({ id: detailId, value: nextDetail });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        const message = cause instanceof Error ? cause.message : "Could not open reservation.";
        setError(message);
        notifyError(message);
        replaceWorkspaceSearchParams({ reservationId: null });
      });
    return () => {
      active = false;
    };
  }, [detailId]);

  useEffect(() => {
    if (!appointmentId) return;
    let active = true;
    reservationRequest<{ record: Record<string, unknown>; events: { action: string; reason?: string | null; createdAt: string }[] }>(`/appointments/${encodeURIComponent(appointmentId)}`)
      .then(({ record, events }) => { if (active) setAppointmentDetail({ id: appointmentId, record, events }); })
      .catch((cause: unknown) => {
        if (!active) return;
        const message = cause instanceof Error ? cause.message : "Could not open appointment.";
        setError(message);
        notifyError(message);
        replaceWorkspaceSearchParams({ appointmentId: null });
      });
    return () => { active = false; };
  }, [appointmentId]);

  const [seenReservationQuery, setSeenReservationQuery] = useState(searchQuery);
  if (seenReservationQuery !== searchQuery) {
    setSeenReservationQuery(searchQuery);
    const today = localDay(new Date().toISOString());
    const params = new URLSearchParams(searchQuery);
    setBranchId(params.get("branchId") ?? "");
    setStatus(params.get("status") ?? "");
    setRangeStart(params.get("from") ?? move(today, -30));
    setRangeEnd(params.get("to") ?? move(today, 60));
    const requestedDate = params.get("date");
    if (isCalendarDate(requestedDate)) setDateState(requestedDate);
    else setDateState(today);
    const requestedView = params.get("calendarView");
    setViewState(
      requestedView === "week" || requestedView === "day"
        ? requestedView
        : "month",
    );
    setPage(1);
  }

  const windowRange = useMemo(() => {
    if (section === "reports") {
      const range = salesReportRange(salesReportDate, salesReportPeriod);
      return {
        from: manilaIso(range.from, "00:00"),
        to: manilaIso(range.to, "00:00"),
      };
    }
    if (section === "calendar") {
      const first = view === "month" ? `${date.slice(0, 7)}-01` : date;
      const start =
        view === "month"
          ? move(first, -((new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7))
          : view === "week"
            ? move(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))
            : date;
      return {
        from: manilaIso(start, "00:00"),
        to: manilaIso(
          move(start, view === "month" ? 42 : view === "week" ? 7 : 1),
          "00:00",
        ),
      };
    }
    return {
      from: manilaIso(rangeStart, "00:00"),
      to: manilaIso(move(rangeEnd, 1), "00:00"),
    };
  }, [section, view, date, rangeStart, rangeEnd, salesReportDate, salesReportPeriod]);
  function changeBranch(value: string) {
    setBranchId(value);
    setPage(1);
    setSalesReportPage(1);
  }
  const requestKey = JSON.stringify([section, branchId, status, appliedSearch, windowRange.from, windowRange.to, page, salesReportPeriod, salesReportDate, salesReportPage]);
  const [loadedKey, setLoadedKey] = useState("");
  const [loadError, setLoadError] = useState("");
  const loadGeneration = useRef(0);
  const contentLoading = loadedKey !== requestKey && !loadError;
  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    const current = () => generation === loadGeneration.current;
    setLoading(true);
    setLoadError("");
    try {
      const hasWorkspaceData = section !== "settings";
      const [access, branchRows, policy, spaceRows, metricRows, bookingRows, appointmentRows, reportRows, salesReportRows] =
        await Promise.all([
          canManage ? loadWorkspaceBranchAccess() : Promise.resolve(null),
          reservationRequest<Branch[]>(section === "settings" ? "/payment-accounts/branches" : "/branches"),
          branchId
            ? reservationRequest<typeof settings>(`/settings${qs({ branchId })}`)
            : Promise.resolve(null),
          hasWorkspaceData
            ? reservationRequest<Space[]>(`/spaces${qs({ branchId })}`)
            : Promise.resolve(null),
          reservationRequest<Summary>(`/summary${qs({ branchId })}`),
          section === "calendar" || section === "list"
            ? reservationRequest<Page<Booking>>(`${section === "calendar" ? "/calendar" : ""}${qs({ branchId, status, search: appliedSearch, from: windowRange.from, to: windowRange.to, page })}`)
            : Promise.resolve(null),
          section === "calendar"
            ? reservationRequest<Appointment[]>(`/appointments${qs({ branchId, from: windowRange.from, to: windowRange.to })}`)
            : Promise.resolve(null),
          section === "reports"
            ? reservationRequest<Record<string, unknown>[]>(`/reports${qs({ branchId, from: windowRange.from, to: windowRange.to })}`)
            : Promise.resolve(null),
          section === "reports"
            ? reservationRequest<SalesReportResponse>(`/reports/sales${qs({ branchId, from: windowRange.from, to: windowRange.to, period: salesReportPeriod, page: salesReportPage, pageSize: 25 })}`)
            : Promise.resolve(null),
        ]);
      if (!current()) return;
      if (access) setBranchAccess(access);
      setBranches(branchRows);
      if (policy) setSettings(policy);
      if (spaceRows) setSpaces(spaceRows);
      if (metricRows) setSummary(metricRows);
      if (bookingRows) setBookings(bookingRows);
      if (appointmentRows) setAppointments(appointmentRows);
      if (reportRows) setReports(reportRows);
      if (salesReportRows) setSalesReport(salesReportRows);
      setLoadedKey(requestKey);
    } catch (e) {
      if (current()) setLoadError(e instanceof Error ? e.message : "Unable to load reservations.");
    } finally {
      if (current()) setLoading(false);
    }
  }, [canManage, branchId, status, appliedSearch, windowRange.from, windowRange.to, page, section, salesReportPeriod, salesReportPage, requestKey]);
  useEffect(() => {
    if (section !== "list") return;
    return scheduleDebouncedSearch(search, appliedSearch, (nextSearch) => {
      setAppliedSearch(nextSearch);
      setPage(1);
    });
  }, [appliedSearch, search, section]);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(), 0);
    const generationRef = loadGeneration;
    return () => { window.clearTimeout(timer); generationRef.current++; };
  }, [load, refresh]);
  useEffect(() => {
    if (section !== "list") return;
    const reservationIds = bookings.items.map((booking) => booking.id);
    const key = JSON.stringify([branchId, reservationIds, paymentRefresh]);
    if (!reservationIds.length) return;

    let active = true;
    const params = new URLSearchParams();
    if (branchId) params.set("branchId", branchId);
    reservationIds.forEach((id) => params.append("reservationIds", id));
    params.set("page", "1");
    reservationRequest<PaymentQueueRow[]>(
      `/payment-verifications?${params.toString()}`,
    )
      .then((rows) => {
        if (active) setPaymentLookup({ key, rows, loading: false, error: "" });
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setPaymentLookup({
          key,
          rows: [],
          loading: false,
          error:
            cause instanceof Error
              ? cause.message
              : "Unable to load payment verification details.",
        });
      });
    return () => {
      active = false;
    };
  }, [section, branchId, bookings.items, paymentRefresh]);
  const quoteKey = JSON.stringify([draft.branchId, draft.roomId, draft.date, draft.start, draft.end, draft.guestCount]);
  const selectedDraftSpace = spaces.find((space) => space.id === draft.roomId);
  const spaceOptionalForPurpose = !editingBooking && ["OCULAR", "VISIT", "OTHER"].includes(purposeType);
  const standaloneAppointment = spaceOptionalForPurpose && !draft.roomId;
  useEffect(() => {
    if (!review || !draft.roomId || !draft.date || !draft.start || !draft.end) return;
    let active = true;
    reservationRequest<ReservationQuote>("/quote", {
      method: "POST",
      body: JSON.stringify({
        branchId: draft.branchId,
        roomId: draft.roomId,
        startAt: manilaIso(draft.date, draft.start),
        endAt: manilaIso(draft.date, draft.end),
        guestCount: Number(draft.guestCount),
      }),
    }).then((value) => {
      if (active) setDraftQuote({ key: quoteKey, value });
    }).catch((cause: unknown) => {
      if (active) setDraftQuoteError({ key: quoteKey, message: cause instanceof Error ? cause.message : "Could not calculate the reservation price." });
    });
    return () => { active = false; };
  }, [review, draft.branchId, draft.roomId, draft.date, draft.start, draft.end, draft.guestCount, quoteKey]);
  const reload = () => setRefresh((v) => v + 1);
  const openPaymentReview = (paymentId: string) => {
    router.push(
      reservationPaymentReviewHref(searchQuery, paymentId, branchId),
    );
  };
  const openCreate = (onDate = date) => {
    setConversionInquiryId(undefined);setConversionRequestKey(undefined);
    const targetBranchId = branchId;
    if (targetBranchId)
      void reservationRequest<typeof settings>(
        `/settings${qs({ branchId: targetBranchId })}`,
      )
        .then(setSettings)
        .catch((e: unknown) => {
          showError(
            e instanceof Error ? e.message : "Unable to load reservation policy.",
          );
        });
    const selectedDate = onDate || localDay(new Date().toISOString());
    setError("");
    setDraft((d) => ({
      ...d,
      date: selectedDate,
      branchId: targetBranchId,
      roomId: "",
      purpose: "",
    }));
    setPurposeType("");
    setReview(false);
    setDraftQuote(null);
    setDraftQuoteError(null);
    setEditingBooking(false);
    setEditingId(null);
    setCreateDate(selectedDate);
  };
  const openDetail = (id: string) => {
    if (id.startsWith("appointment:")) {
      replaceWorkspaceSearchParams({ appointmentId: id.slice("appointment:".length) });
      return;
    }
    setDetailId(id);
    setDetail(null);
  };
  const openEdit = () => {
    if (!detail) return;
    const r = detail.record;
    const start = new Date(String(r.start_date_time));
    const end = new Date(String(r.end_date_time));
    const hm = (v: Date) =>
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Manila",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }).format(v);
    setDraft({
      branchId: String(r.branch_id),
      roomId: String(r.room_id ?? ""),
      date: localDay(start.toISOString()),
      start: hm(start),
      end: hm(end),
      guestCount: String(r.guest_count ?? 1),
      purpose: String(r.purpose ?? ""),
      customerName: String(r.customer_name ?? ""),
      customerEmail: String(r.customer_email ?? ""),
      customerPhone: String(r.customer_phone ?? ""),
      companyName: String(r.company_name ?? ""),
      specialRequests: String(r.special_requests ?? ""),
      notes: String(r.notes ?? ""),
    });
    setPurposeType(purposeTypeFor(String(r.purpose ?? "")));
    setDetailId(null);
    setDetail(null);
    setEditingBooking(true);
    setEditingId(String(r.id));
    setReview(false);
    setDraftQuote(null);
    setDraftQuoteError(null);
    setCreateDate("edit");
  };
  const mutate = async (
    path: string,
    body?: object,
    method = "POST",
    successMessage = "Changes saved successfully.",
  ) => {
    setBusy(true);
    setError("");
    try {
      await reservationRequest(path, {
        method,
        body: body ? JSON.stringify(body) : "{}",
      });
      notifySuccess(successMessage);
      reload();
      return true;
    } catch (e) {
      showError(e instanceof Error ? e.message : "Action failed.");
      return false;
    } finally {
      setBusy(false);
    }
  };
  const submitBooking = async (e: FormEvent) => {
    e.preventDefault();
    if (draft.start && draft.end && draft.end <= draft.start) {
      showError("End time must be later than the start time.");
      return;
    }
    if (!review) {
      const bookingWeekday =
        new Date(`${draft.date}T12:00:00+08:00`).getUTCDay() || 7;
      if (!settings.allowedDays.includes(bookingWeekday)) {
        showError("Reservations are not available on the selected day.");
        return;
      }
      if (draft.start < settings.openTime || draft.end > settings.closeTime) {
        showError(
          `Choose a time between ${settings.openTime} and ${settings.closeTime}.`,
        );
        return;
      }
      setError("");
    }
    if (!review) {
      setBusy(true);
      setError("");
      try {
        setReview(true);
      } catch (e) {
        showError(
          e instanceof Error ? e.message : "Could not check availability.",
        );
      } finally {
        setBusy(false);
      }
      return;
    }
    const payload = {
      inquiryId: editingBooking ? undefined : conversionInquiryId,
      inquiryRequestKey: editingBooking ? undefined : conversionRequestKey,
      branchId: draft.branchId,
      roomId: draft.roomId,
      startAt: manilaIso(draft.date, draft.start),
      endAt: manilaIso(draft.date, draft.end),
      guestCount: Number(draft.guestCount),
      purpose: draft.purpose,
      customerName: draft.customerName,
      customerEmail: draft.customerEmail,
      customerPhone: draft.customerPhone,
      companyName: draft.companyName,
      specialRequests: draft.specialRequests,
      notes: draft.notes,
    };
    if (standaloneAppointment) {
      const appointmentNotes = [
        purposeType === "OTHER" ? draft.purpose.trim() : "",
        draft.specialRequests.trim(),
        draft.notes.trim(),
      ].filter(Boolean).join("\n\n");
      if (appointmentNotes.length > 2000) {
        showError("Appointment notes must be 2,000 characters or fewer.");
        return;
      }
      const appointmentSaved = await mutate("/appointments", {
        branchId: draft.branchId,
        appointmentType: purposeType === "OCULAR" ? "OCULAR" : purposeType === "VISIT" ? "OFFICE_VISIT" : "OTHER",
        customerName: draft.customerName,
        customerEmail: draft.customerEmail,
        customerPhone: draft.customerPhone,
        startAt: payload.startAt,
        endAt: payload.endAt,
        visitorCount: payload.guestCount,
        notes: appointmentNotes || undefined,
      }, "POST", "Appointment created.");
      if (appointmentSaved) {
        setCreateDate(null);
        setReview(false);
      }
      return;
    }
    const ok = await mutate(
      editingBooking ? `/${encodeURIComponent(editingId ?? "")}` : "",
      payload,
      editingBooking ? "PATCH" : "POST",
      editingBooking ? "Reservation updated." : "Reservation created.",
    );
    if (ok) {
      setConversionInquiryId(undefined);setConversionRequestKey(undefined);
      if(conversionSourceId)router.replace("/reservations/list");
      setCreateDate(null);
      setReview(false);
      setEditingBooking(false);
      setEditingId(null);
    }
  };
  const performAction = async (name: string, reason = "") => {
    if (!detailId) return false;
    const saved = await mutate(
      `/${encodeURIComponent(detailId)}/${name}`,
      { reason },
      "POST",
      `Reservation ${name === "approve" ? "approved" : statusLabel(name).toLowerCase()}.`,
    );
    if (saved) {
      setDetail(
        await reservationRequest<Detail>(`/${encodeURIComponent(detailId)}`),
      );
    }
    return saved;
  };
  const action = (name: string) => {
    const reservationAction =
      name === "decline-or-cancel"
        ? String(detail?.record.status) === "PENDING"
          ? "reject"
          : "cancel"
        : name;
    if (["reject", "cancel", "no-show"].includes(reservationAction)) {
      setReasonDraft("");
      setReasonAction(reservationAction);
      return;
    }
    void performAction(reservationAction);
  };
  const submitReason = async (e: FormEvent) => {
    e.preventDefault();
    if (!reasonAction || !reasonDraft.trim()) return;
    if (await performAction(reasonAction, reasonDraft.trim())) {
      setReasonAction(null);
      setReasonDraft("");
    }
  };
  const selectMetric = (label: string) => {
    const today = localDay(new Date().toISOString());
    setPage(1);
    if (label === "Available spaces") {
      router.push(
        `/reservations/spaces${branchId ? `?branchId=${encodeURIComponent(branchId)}` : ""}`,
      );
      return;
    }
    const filters = new URLSearchParams();
    if (branchId) filters.set("branchId", branchId);
    if (label === "Today") {
      filters.set("from", today);
      filters.set("to", today);
      router.push(`/reservations/list?${filters.toString()}`);
      return;
    }
    if (label === "Upcoming") {
      filters.set("from", today);
      filters.set("to", move(today, 60));
      router.push(`/reservations/list?${filters.toString()}`);
      return;
    }
    const nextStatus: Record<string, string> = {
      "Pending approval": "PENDING",
      "Checked in": "CHECKED_IN",
      Completed: "COMPLETED",
    };
    if (nextStatus[label]) {
      const next = status === nextStatus[label] ? "" : nextStatus[label];
      if (next) filters.set("status", next);
      router.push(
        `/reservations/list${filters.size ? `?${filters.toString()}` : ""}`,
      );
    }
  };
  const navDate = (direction: number) => {
    if (view !== "month") {
      setDate(move(date, direction * (view === "week" ? 7 : 1)));
      return;
    }
    const next = new Date(`${date}T00:00:00Z`);
    next.setUTCDate(1);
    next.setUTCMonth(next.getUTCMonth() + direction);
    setDate(day(next));
  };
  const invalidBookingTime = Boolean(draft.start && draft.end && draft.end <= draft.start);
  const duration = Math.max(
    0,
    (new Date(manilaIso(draft.date || date, draft.end)).getTime() -
      new Date(manilaIso(draft.date || date, draft.start)).getTime()) /
      3600000,
  );
  const tabIcons = {
    calendar: CalendarDays,
    list: ClipboardList,
    spaces: DoorOpen,
    reports: ChartNoAxesCombined,
    settings: Settings2,
  };
  const metricIcons = {
    Today: CalendarDays,
    Upcoming: Clock3,
    "Pending approval": Clock3,
    "Available spaces": DoorOpen,
    "Checked in": BadgeCheck,
    Completed: CheckCheck,
  };
  const tabs = sections.filter(
    (x) => x.key === "settings" ? settingsAccess || canManage : canManage || !(["reports"] as Section[]).includes(x.key),
  );

  return (
    <main className={s.workspace}>
      <PageHeader className={s.top}>
        <div className={s.heroCopy}>
          <p className={s.eyebrow}>BUSINESS / RESERVATIONS</p>
          <PageHeading>
            Reservations <span className={s.liveMark} aria-hidden="true" />
          </PageHeading>
          <p>Schedule customer visits and manage reservation requests.</p>
        </div>
        <div className={s.headerActions}>
          <span className={s.branchContext}>
            {branchId
              ? branches.find((b) => b.id === branchId)?.name
              : "All authorized branches"}
          </span>
          <button
            type="button"
            className={s.primary}
            onClick={() => openCreate()}
            aria-haspopup="dialog"
          >
            <Plus size={18} /> Create reservation
          </button>
        </div>
      </PageHeader>
      <nav className={s.tabs} aria-label="Reservations sections">
        {tabs.map((x) => (
          <Link
            key={x.key}
            href={x.href}
            aria-current={section === x.key ? "page" : undefined}
            className={section === x.key ? s.activeTab : ""}
          >
            {(() => {
              const Icon = tabIcons[x.key];
              return <Icon size={17} aria-hidden="true" />;
            })()}
            <span>{x.label}</span>
            {x.key === "list" && summary.pending > 0 && (
              <span className={s.tabCount}>{summary.pending}</span>
            )}
          </Link>
        ))}
      </nav>
      {section !== "settings" && <div className={s.metrics}>
        {(
          [
            ["Today", summary.today],
            ["Upcoming", summary.upcoming],
            ["Pending approval", summary.pending],
            ["Available spaces", summary.availableSpaces],
            ["Checked in", summary.checkedIn],
            ["Completed", summary.completed],
          ] as const
        ).map(([label, value]) => (
          <button
            key={label}
            type="button"
            className={`${s.metric} ${(label === "Pending approval" && status === "PENDING") || (label === "Checked in" && status === "CHECKED_IN") || (label === "Completed" && status === "COMPLETED") ? s.metricSelected : ""}`}
            onClick={() => selectMetric(label)}
            aria-label={`Show ${label.toLowerCase()}`}
          >
            {(() => {
              const Icon = metricIcons[label];
              return (
                <span className={s.metricIcon}>
                  <Icon size={17} aria-hidden="true" />
                </span>
              );
            })()}
            <span className={s.metricLabel}>{label}</span>
            <strong>{contentLoading ? <Skeleton className="loading-card-value" /> : loadedKey === requestKey ? value : "Unavailable"}</strong>
            <span className={s.metricHint}>
              {label === "Available spaces"
                ? "View spaces"
                : label === "Pending approval"
                  ? "Review queue"
                  : "View reservations"}
            </span>
          </button>
        ))}
      </div>}
      <section className={s.panel}>
        <div className={s.panelHead}>
          <div className={s.panelTitle}>
            <span className={s.sectionIcon}>
              {(() => {
                const Icon = tabIcons[section];
                return <Icon size={18} aria-hidden="true" />;
              })()}
            </span>
            <div>
              <h2>{sections.find((x) => x.key === section)?.label}</h2>
              <p>
                {section === "calendar"
                  ? "Choose a day or select a reservation to view details."
                  : section === "list"
                    ? "Review reservations and their latest submitted payment details together."
                    : section === "spaces"
                      ? "Reservable rooms and their current capacity and rates."
                      : section === "reports"
                        ? "Booked value is separate from recorded payments."
                        : "Reservation policy for the selected branch."}
              </p>
            </div>
          </div>
          <button
            className={`${s.iconButton} ${loading ? s.spin : ""}`}
            aria-label="Refresh reservations"
            title="Refresh"
            onClick={reload}
            disabled={loading}
          >
            <RefreshCw size={17} />
          </button>
        </div>
        <div className={`${s.filters} ${section === "spaces" ? s.spaceFilters : ""}`}>
          <label>
            Branch
            <select
              value={branchId}
              onChange={(e) => changeBranch(e.target.value)}
            >
              <option value="">All authorized branches</option>
              {(branchAccess?.canSwitch ? branchAccess.branches : branches).map(
                (b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ),
              )}
            </select>
          </label>
          {section === "spaces" && canManage && (
            <button
              type="button"
              className={s.primary}
              onClick={() => {
                setEditingSpace(null);
                setSpacePricingModel("HOURLY");
                setSpaceType("MEETING_ROOM");
                setSpaceBranchId(branchId || branches[0]?.id || "");
                setSpaceDialog(true);
              }}
            >
              <Plus size={16} /> Add space
            </button>
          )}
          {(section === "calendar" || section === "list") && (
            <>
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
                    "PENDING",
                    "CONFIRMED",
                    "CHECKED_IN",
                    "COMPLETED",
                    "CANCELLED",
                    "REJECTED",
                    "NO_SHOW",
                  ].map((x) => (
                    <option key={x} value={x}>
                      {statusLabel(x)}
                    </option>
                  ))}
                </select>
              </label>
              <FormLayout
                density="compact"
                className={s.searchForm}
                onSubmit={(e) => {
                  e.preventDefault();
                  setAppliedSearch(search.trim());
                  setPage(1);
                }}
              >
                <label className={s.search}>
                  Search reservations
                  <span className={s.searchControl}>
                    <Search size={16} aria-hidden="true" />
                    <input
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Customer name or reservation reference"
                    />
                  </span>
                </label>
                <button className={s.secondary} type="submit">
                  Search
                </button>
              </FormLayout>
            </>
          )}
          {section === "list" && (
            <>
              <label>
                From
                <input
                  type="date"
                  value={rangeStart}
                  onChange={(e) => {
                    setRangeStart(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
              <label>
                Through
                <input
                  type="date"
                  value={rangeEnd}
                  onChange={(e) => {
                    setRangeEnd(e.target.value);
                    setPage(1);
                  }}
                />
              </label>
            </>
          )}
        </div>
        {loadError && section !== "reports" && <div className={s.error} role="alert">{loadError} <button type="button" onClick={reload}>Try again</button></div>}
        {loading && loadedKey === requestKey && <p role="status">Updating reservations...</p>}
        {contentLoading && section !== "calendar" && section !== "reports" ? (
          <ReservationSectionSkeleton section={section} view={view} />
        ) : null}
        {section === "calendar" && (
          <>
            <div className={s.calendarBar}>
              <div className={s.dateControls}>
                <button
                  onClick={() => navDate(-1)}
                  aria-label="Previous period"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  onClick={() => setDate(localDay(new Date().toISOString()))}
                >
                  Today
                </button>
                <button onClick={() => navDate(1)} aria-label="Next period">
                  <ChevronRight size={18} />
                </button>
                <strong>
                  {dateLabel(manilaIso(date, "12:00"), {
                    month: "long",
                    year: "numeric",
                    day: "numeric",
                  })}
                </strong>
              </div>
              <div className={s.segmented} aria-label="Calendar view">
                {(["month", "week", "day"] as CalendarView[]).map((x) => (
                  <button
                    key={x}
                    aria-pressed={view === x}
                    onClick={() => setView(x)}
                  >
                    {statusLabel(x)}
                  </button>
                ))}
              </div>
              <label className={s.calendarTypeFilter}>
                Reservation type
                <select
                  value={calendarType}
                  onChange={(event) => setCalendarType(event.target.value as ReservationType)}
                >
                  <option value="ALL">All types</option>
                  {reservationTypes.map((type) => (
                    <option key={type} value={type}>{purposeLabels[type]}</option>
                  ))}
                </select>
              </label>
            </div>
            {contentLoading ? <ReservationSectionSkeleton section="calendar" view={view} /> : !loadError && <BookingCalendar
              date={date}
              view={view}
              items={calendarBookings}
              onSelect={openDetail}
              onCreate={openCreate}
              selectedDate={date}
              onDateSelect={setDate}
              showBranch={!branchId}
            />}
            <div
              className={s.purposeLegend}
              aria-label="Reservation purpose colors"
            >
              {[
                ["Ocular", s.purposeOcular],
                ["Visit", s.purposeVisit],
                ["Meeting", s.purposeMeeting],
                ["Coworking", s.purposeCoworking],
                ["Private", s.purposePrivate],
                ["Other", s.purposeOther],
              ].map(([label, colorClass]) => (
                <span key={label}>
                  <i className={colorClass} aria-hidden="true" /> {label}
                </span>
              ))}
            </div>
            {!contentLoading && !loadError && bookings.total > bookings.items.length && (
              <p className={s.notice}>
                Showing {bookings.items.length} of {bookings.total} reservations in this period. Narrow the
                branch or status filter to see the rest.
              </p>
            )}
            {!contentLoading && !loadError && calendarBookings.length === 0 && (
              <p className={s.empty}>
                {bookings.items.length === 0
                  ? "No reservations in this period. Select a day to create one."
                  : `No ${calendarType === "ALL" ? "matching" : purposeLabels[calendarType].toLowerCase()} reservations in this period.`}
              </p>
            )}
          </>
        )}
        {!contentLoading && !loadError && section === "list" && (
          <>
            <ReservationPaymentTable
              bookings={bookings.items}
              payments={currentPaymentLookup.rows}
              paymentLoading={currentPaymentLookup.loading}
              paymentError={currentPaymentLookup.error}
              onOpenReservation={openDetail}
              onReviewPayment={openPaymentReview}
              onRetryPayments={() => setPaymentRefresh((value) => value + 1)}
            />
            <div data-table-pagination="" className={s.pagination}>
              <span>
                {bookings.total} reservations · Page {page}
              </span>
              <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              <button
                disabled={page * bookings.pageSize >= bookings.total}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </>
        )}
        {!contentLoading && !loadError && section === "spaces" && (
          <>
            <SpaceGallery
              spaces={spaces}
              canManage={canManage}
              onEdit={(space) => {
                setEditingSpace(space);
                setSpacePricingModel(space.pricingModel ?? "HOURLY");
                setSpaceType(space.type);
                setSpaceBranchId(space.branchId);
                setSpaceDialog(true);
              }}
              onBlock={setBlockSpace}
            />
          </>
        )}
        {section === "reports" && (
          <>
            <SalesReportPanel
              period={salesReportPeriod}
              anchorDate={salesReportDate}
              report={salesReport}
              loading={contentLoading}
              error={loadError}
              onPeriodChange={(period) => { setSalesReportPeriod(period); setSalesReportPage(1); }}
              onAnchorDateChange={(nextDate) => { setSalesReportDate(nextDate); setSalesReportPage(1); }}
              onPageChange={setSalesReportPage}
              onOpenReservation={openDetail}
            />
            {!contentLoading && !loadError && (
              <section className={s.panel} aria-labelledby="reservation-activity-heading">
                <div className={s.panelHead}>
                  <h2 id="reservation-activity-heading">Reservation activity summary</h2>
                  <p>Bookings grouped by branch for the selected period.</p>
                </div>
                <div className={s.sectionActions}>
                  <button
                    className={s.secondary}
                    onClick={() => {
                      const header =
                        "Branch,Category,Reservations,Confirmed,Cancelled,No-show,Reservation value,Recorded payments";
                      const lines = reports.map((r) =>
                        [
                          r.branch,
                          r.category,
                          r.total,
                          r.confirmed,
                          r.cancelled,
                          r.noShow,
                          r.bookedValue,
                          r.recordedPayments,
                        ]
                          .map((v) => `"${String(v ?? "").replaceAll('"', '""')}"`)
                          .join(","),
                      );
                      const blob = new Blob([[header, ...lines].join("\n")], {
                        type: "text/csv",
                      });
                      const a = document.createElement("a");
                      a.href = URL.createObjectURL(blob);
                      a.download = "reservation-report.csv";
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                  >
                    <Download size={16} /> Export CSV
                  </button>
                </div>
                <div className={s.reportList}>
                  {reports.map((r, i) => (
                    <article key={i} className={s.reportRow}>
                      <strong>{String(r.category)}</strong>
                      <span>{String(r.branch)}</span>
                      <span>{String(r.total)} reservations</span>
                      <span>Booked {money(Number(r.bookedValue))}</span>
                      <span>Recorded {money(Number(r.recordedPayments))}</span>
                    </article>
                  ))}
                </div>
                {!reports.length && (
                  <p className={s.empty}>No reservation activity for this period.</p>
                )}
              </section>
            )}
          </>
        )}
        {section === "list" && searchParams.has("paymentId") && (
          <PaymentVerificationPanel
            branchId={branchId}
            embedded
            onDecisionSaved={() =>
              setPaymentRefresh((value) => value + 1)
            }
          />
        )}
        {!contentLoading && !loadError && section === "settings" && (
          <>
            <PaymentAccountSettings branchId={branchId} branches={branches} />
            {!branchId ? (
              <p className={s.empty}>
                Choose a branch to view its reservation settings.
              </p>
            ) : (
              <FormLayout
                className={s.settingsForm}
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (settings.openTime >= settings.closeTime) {
                    showError(
                      "Reservation close time must be after its opening time.",
                    );
                    return;
                  }
                  if (settings.allowedDays.length === 0) {
                    showError("Choose at least one available reservation day.");
                    return;
                  }
                  setError("");
                  if (
                    await mutate(
                      `/settings${qs({ branchId })}`,
                      settings,
                      "PATCH",
                      "Reservation settings saved.",
                    )
                  )
                    reload();
                }}
              >
                <section
                  className={s.settingsGroup}
                  aria-labelledby="booking-rules-heading"
                >
                  <div className={s.settingsGroupHeading}>
                    <h3 id="booking-rules-heading">Reservation rules</h3>
                    <p>
                      Set how far ahead customers can book and the standard
                      reservation length.
                    </p>
                  </div>
                  <div className={s.settingsFields}>
                    <label>
                      <FieldLabel required>Minimum advance notice</FieldLabel>
                      <span>Minutes before the reservation</span>
                      <input
                        required
                        type="number"
                        min="0"
                        max="10080"
                        value={settings.minAdvanceMinutes}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            minAdvanceMinutes: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      <FieldLabel required>Maximum reservation window</FieldLabel>
                      <span>How far ahead customers can request a reservation</span>
                      <input
                        required
                        type="number"
                        min="1"
                        max="1095"
                        value={settings.maxAdvanceDays}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            maxAdvanceDays: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                    <label>
                      <FieldLabel required>Default reservation duration</FieldLabel>
                      <span>Minutes</span>
                      <input
                        required
                        type="number"
                        min="30"
                        max="1440"
                        value={settings.defaultDurationMinutes}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            defaultDurationMinutes: Number(e.target.value),
                          })
                        }
                      />
                    </label>
                  </div>
                  <label className={`${s.checkbox} ${s.settingsToggle}`}>
                    <input
                      type="checkbox"
                      checked={settings.autoConfirm}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          autoConfirm: e.target.checked,
                        })
                      }
                    />
                    <span>
                      <strong>Automatically confirm available reservations</strong>
                      <small>Turn off to require manager approval.</small>
                    </span>
                  </label>
                </section>

                <section
                  className={s.settingsGroup}
                  aria-labelledby="booking-hours-heading"
                >
                  <div className={s.settingsGroupHeading}>
                    <h3 id="booking-hours-heading">Operating hours</h3>
                    <p>
                      Reservations must start and finish within these hours
                      (Manila time).
                    </p>
                  </div>
                  <div className={`${s.settingsFields} ${s.hoursFields}`}>
                    <label>
                      <FieldLabel required={true}>Opens at</FieldLabel>
                      <input
                        required
                        type="time"
                        value={settings.openTime}
                        onChange={(e) =>
                          setSettings({ ...settings, openTime: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      <FieldLabel required={true}>Closes at</FieldLabel>
                      <input
                        required
                        type="time"
                        min={settings.openTime}
                        value={settings.closeTime}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            closeTime: e.target.value,
                          })
                        }
                      />
                    </label>
                  </div>
                </section>

                <section
                  className={s.settingsGroup}
                  aria-labelledby="booking-days-heading"
                >
                  <div className={s.settingsGroupHeading}>
                    <h3 id="booking-days-heading">Available days</h3>
                    <p>
                      Choose the days when this branch accepts reservations.
                    </p>
                  </div>
                  <div
                    className={s.dayPresets}
                    aria-label="Common day schedules"
                  >
                    {[
                      { label: "Monday–Friday", days: [1, 2, 3, 4, 5] },
                      { label: "Monday–Saturday", days: [1, 2, 3, 4, 5, 6] },
                      { label: "Every day", days: [1, 2, 3, 4, 5, 6, 7] },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        aria-pressed={
                          preset.days.length === settings.allowedDays.length &&
                          preset.days.every((value) =>
                            settings.allowedDays.includes(value),
                          )
                        }
                        onClick={() =>
                          setSettings({ ...settings, allowedDays: preset.days })
                        }
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                  <fieldset className={s.weekdayOptions}>
                    <legend>Custom schedule</legend>
                    {weekdayOptions.map((dayOption) => (
                      <label key={dayOption.value}>
                        <input
                          type="checkbox"
                          checked={settings.allowedDays.includes(
                            dayOption.value,
                          )}
                          onChange={(e) => {
                            const allowedDays = e.target.checked
                              ? [...settings.allowedDays, dayOption.value].sort(
                                  (a, b) => a - b,
                                )
                              : settings.allowedDays.filter(
                                  (day) => day !== dayOption.value,
                                );
                            setSettings({ ...settings, allowedDays });
                          }}
                        />
                        {dayOption.label}
                      </label>
                    ))}
                  </fieldset>
                </section>

                <div className={s.settingsFooter}>
                  <p>
                    These rules apply to new and edited reservations for this
                    branch.
                  </p>
                  <button className={s.primary} disabled={busy}>
                    {busy ? "Saving…" : "Save settings"}
                  </button>
                </div>
              </FormLayout>
            )}
          </>
        )}
      </section>
      {createDate && (
        <Modal
          title={
            editingBooking
              ? review
                ? "Review changes"
                : "Edit reservation"
              : review
                ? standaloneAppointment ? "Review appointment" : "Review reservation"
                : standaloneAppointment ? "New appointment" : "New reservation"
          }
          onClose={() => setCreateDate(null)}
        >
          <FormLayout className={s.form} onSubmit={submitBooking}>
            {error && (
              <p className={s.error} role="alert">
                {error}
              </p>
            )}
            {!review ? (
              <>
                <label>
                  <FieldLabel>Purpose</FieldLabel>
                  <select
                    value={purposeType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setPurposeType(nextType);
                      if (nextType !== "OTHER")
                        setDraft({ ...draft, purpose: purposeLabels[nextType] ?? "" });
                      else if (purposeType !== "OTHER")
                        setDraft({ ...draft, purpose: "" });
                    }}
                  >
                    <option value="">No purpose selected</option>
                    <option value="OCULAR">Ocular</option>
                    <option value="VISIT">Visit</option>
                    <option value="MEETING">Meeting</option>
                    <option value="COWORKING">Coworking</option>
                    <option value="PRIVATE">Private</option>
                    <option value="OTHER">Other</option>
                  </select>
                </label>
                {purposeType === "OTHER" && (
                  <label>
                    <FieldLabel required={true}>Specify purpose</FieldLabel>
                    <input required maxLength={1000} value={draft.purpose} onChange={(e) => setDraft({ ...draft, purpose: e.target.value })} placeholder="Enter the reservation purpose" />
                  </label>
                )}
                {spaceOptionalForPurpose && <p className={s.timeHint}>You can continue without a space. This will be saved as a standalone appointment and will not reserve room or coworking capacity.</p>}
                <h3>
                  <CalendarDays size={17} /> {standaloneAppointment ? "Appointment details" : "Reservation details"}
                </h3>
                <div className={s.formGrid}>
                  <label>
                    <FieldLabel required={true}>Branch Location</FieldLabel>
                    <select
                      required
                      value={draft.branchId}
                      onChange={(e) => {
                        const nextBranchId = e.target.value;
                        setDraft({
                          ...draft,
                          branchId: nextBranchId,
                          roomId: "",
                        });
                        void reservationRequest<Space[]>(
                          `/spaces${qs({ branchId: nextBranchId })}`,
                        )
                          .then(setSpaces)
                          .catch((error: unknown) => {
                            showError(
                              error instanceof Error
                                ? error.message
                                : "Unable to load spaces.",
                            );
                          });
                        void reservationRequest<typeof settings>(
                          `/settings${qs({ branchId: nextBranchId })}`,
                        )
                          .then(setSettings)
                          .catch((error: unknown) => {
                            showError(
                              error instanceof Error
                                ? error.message
                                : "Unable to load reservation policy.",
                            );
                          });
                      }}
                    >
                      <option value="" disabled>
                        Choose a branch
                      </option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    <FieldLabel required={!spaceOptionalForPurpose}>Type or Services</FieldLabel>
                    <select
                      required={!spaceOptionalForPurpose}
                      value={draft.roomId}
                      onChange={(e) =>
                        setDraft({ ...draft, roomId: e.target.value })
                      }
                    >
                      <option value="">
                        {spaceOptionalForPurpose ? "No space needed — appointment only" : "Choose a space"}
                      </option>
                      {spaces
                        .filter(
                          (space) =>
                            space.branchId === draft.branchId &&
                            space.isActive &&
                            !["MAINTENANCE", "INACTIVE"].includes(space.status),
                        )
                        .map((space) => (
                          <option key={space.id} value={space.id}>
                            {space.name} · capacity {space.capacity} ·{" "}
                            {money(space.hourlyRate)}/hour
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    <FieldLabel required={true}>Date Reservation</FieldLabel>
                    <input
                      required
                      type="date"
                      value={draft.date}
                      onChange={(e) =>
                        setDraft({ ...draft, date: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <FieldLabel required={true}>Start time</FieldLabel>
                    <input
                      required
                      type="time"
                      min={settings.openTime}
                      max={settings.closeTime}
                      value={draft.start}
                      onChange={(e) =>
                        setDraft({ ...draft, start: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <FieldLabel required={true}>End time</FieldLabel>
                    <input
                      required
                      type="time"
                      min={draft.start > settings.openTime ? draft.start : settings.openTime}
                      max={settings.closeTime}
                      value={draft.end}
                      aria-invalid={invalidBookingTime || undefined}
                      aria-describedby="reservation-end-time-hint"
                      onChange={(e) =>
                        setDraft({ ...draft, end: e.target.value })
                      }
                    />
                    <small id="reservation-end-time-hint" className={invalidBookingTime ? s.timeError : s.timeHint} role={invalidBookingTime ? "alert" : undefined}>
                      {invalidBookingTime ? "End time must be later than the start time." : "Choose an end time after the start time."}
                    </small>
                    {selectedDraftSpace?.pricingModel === "PACKAGE" && (
                      <small className={s.timeHint}>
                        Package includes {selectedDraftSpace.includedDurationMinutes ?? 0} minutes.
                        {selectedDraftSpace.extensionsAllowed
                          ? ` Extensions add ${money(selectedDraftSpace.extensionPrice ?? 0)} per ${selectedDraftSpace.extensionIntervalMinutes ?? 0} minutes, up to ${selectedDraftSpace.maxExtensionMinutes ?? 0} extra minutes.`
                          : " Extensions are not enabled for this space."}
                      </small>
                    )}
                  </label>
                  <label>
                    <FieldLabel required={true}>Total No. of Client</FieldLabel>
                    <input
                      required
                      type="number"
                      min="1"
                      max={10000}
                      value={draft.guestCount}
                      onChange={(e) =>
                        setDraft({ ...draft, guestCount: e.target.value })
                      }
                    />
                  </label>
                </div>
                <h3>Customer details</h3>
                <div className={s.formGrid}>
                  <label>
                    <FieldLabel required={true}>Full name</FieldLabel>
                    <input
                      required
                      maxLength={200}
                      value={draft.customerName}
                      onChange={(e) =>
                        setDraft({ ...draft, customerName: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <FieldLabel required={true}>Email</FieldLabel>
                    <input
                      required
                      type="email"
                      value={draft.customerEmail}
                      onChange={(e) =>
                        setDraft({ ...draft, customerEmail: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    <FieldLabel required={true}>Contact number</FieldLabel>
                    <input
                      required
                      type="tel"
                      minLength={8}
                      maxLength={50}
                      value={draft.customerPhone}
                      onChange={(e) =>
                        setDraft({ ...draft, customerPhone: e.target.value })
                      }
                    />
                  </label>
                  <label>
                    Company
                    <input
                      value={draft.companyName}
                      onChange={(e) =>
                        setDraft({ ...draft, companyName: e.target.value })
                      }
                    />
                  </label>
                </div>
                <label>
                  Special requests
                  <textarea
                    value={draft.specialRequests}
                    onChange={(e) =>
                      setDraft({ ...draft, specialRequests: e.target.value })
                    }
                  />
                </label>
                <p className={s.estimate}>
                  <Clock3 size={17} />
                  {duration.toFixed(1)} hours
                </p>
              </>
            ) : (
              <div className={s.review}>
                <p>
                  <strong>{draft.customerName}</strong> · {draft.customerEmail}
                </p>
                <p>
                  {spaces.find((space) => space.id === draft.roomId)?.name ??
                    (standaloneAppointment ? "Standalone appointment — no space" : "Space not selected")}{" "}
                  · {draft.date} · {draft.start}–{draft.end} ·{" "}
                  {draft.guestCount} guests
                </p>
                <p>
                  {standaloneAppointment
                    ? "No room or coworking capacity will be reserved, and no space fee will be charged."
                    : draftQuote?.key === quoteKey
                    ? <>Estimated total: {money(draftQuote.value.totalAmount)}{draftQuote.value.pricingModel === "PACKAGE" && <> (base {money(draftQuote.value.baseAmount)}{draftQuote.value.extensionAmount > 0 ? ` + extension ${money(draftQuote.value.extensionAmount)}` : ""})</>}</>
                    : draftQuoteError?.key === quoteKey
                      ? <span role="alert">Price check failed: {draftQuoteError.message}</span>
                      : <span role="status">Calculating reservation price…</span>}
                </p>
                {!standaloneAppointment && draftQuote?.key === quoteKey && draftQuote.value.pricingModel === "PACKAGE" && (
                  <p>
                    Package includes {draftQuote.value.includedDurationMinutes} minutes.
                    {draftQuote.value.extensionDurationMinutes > 0
                      ? ` Extension: ${draftQuote.value.extensionDurationMinutes} minutes, ${money(draftQuote.value.extensionAmount)}.`
                      : " No extension charge for this duration."}
                    {editingBooking && " Saving this edit recalculates the total using the space’s current pricing."}
                  </p>
                )}
                <p>
                  {standaloneAppointment
                    ? "Branch hours, visitor details and appointment dates are checked by the server when you submit."
                    : "Reservation dates, branch access and approval status are checked by the server when you submit."}
                </p>
              </div>
            )}
            <div className={s.dialogActions}>
              {review && (
                <button
                  type="button"
                  className={s.secondary}
                  onClick={() => setReview(false)}
                >
                  Back
                </button>
              )}
              <button
                type="submit"
                className={s.primary}
                disabled={busy || duration <= 0 || (review && !standaloneAppointment && draftQuote?.key !== quoteKey)}
              >
                {busy
                  ? "Saving…"
                  : review
                    ? editingBooking
                      ? "Save changes"
                      : standaloneAppointment ? "Submit appointment" : "Submit reservation"
                    : editingBooking
                      ? "Review changes"
                      : "Review reservation"}
              </button>
            </div>
          </FormLayout>
        </Modal>
      )}
      {reasonAction && (
        <Modal
          title={
            reasonAction === "reject" || reasonAction === "cancel"
              ? "Decline or cancel reservation"
              : `${statusLabel(reasonAction)} reservation`
          }
          onClose={() => setReasonAction(null)}
        >
          <FormLayout className={s.form} onSubmit={submitReason}>
            <p className={s.reasonIntro}>
              Add a reason to keep the reservation history clear for the team.
            </p>
            <label>
              <FieldLabel required={true}>Reason</FieldLabel>
              <textarea
                autoFocus
                required
                minLength={3}
                maxLength={1000}
                value={reasonDraft}
                onChange={(e) => setReasonDraft(e.target.value)}
                placeholder="Briefly explain this decision"
              />
            </label>
            <div className={s.dialogActions}>
              <button
                type="button"
                className={s.secondary}
                onClick={() => setReasonAction(null)}
              >
                Keep reservation
              </button>
              <button
                type="submit"
                className={s.primary}
                disabled={busy || reasonDraft.trim().length < 3}
              >
                {busy
                  ? "Saving…"
                  : reasonAction === "reject" || reasonAction === "cancel"
                    ? "Confirm"
                    : statusLabel(reasonAction)}
              </button>
            </div>
          </FormLayout>
        </Modal>
      )}
      {appointmentId && (
        <Modal title="Appointment details" onClose={() => replaceWorkspaceSearchParams({ appointmentId: null })}>
          {!appointmentDetail || appointmentDetail.id !== appointmentId ? <ReservationDetailSkeleton /> : (
            <div className={s.detail}>
              <section className={s.detailSummary}>
                <p className={s.reference}>{String(appointmentDetail.record.reference ?? appointmentId)} · Appointment</p>
                <div className={s.detailTitle}>
                  <h3>{String(appointmentDetail.record.customerName ?? "Customer not recorded")}</h3>
                  <span className={`${s.badge} ${statusClass(String(appointmentDetail.record.status))}`}>{statusLabel(String(appointmentDetail.record.status))}</span>
                </div>
              </section>
              <section className={s.detailSection}>
                <h4>Appointment details</h4>
                <dl className={s.detailGrid}>
                  {[
                    ["Type", String(appointmentDetail.record.appointmentType ?? "Appointment").replaceAll("_", " ")],
                    ["Branch", appointmentDetail.record.branchName],
                    ["Space", appointmentDetail.record.roomName ?? "Unassigned"],
                    ["Starts", appointmentDetail.record.startAt && `${dateLabel(String(appointmentDetail.record.startAt))} ${timeLabel(String(appointmentDetail.record.startAt))}`],
                    ["Ends", appointmentDetail.record.endAt && `${dateLabel(String(appointmentDetail.record.endAt))} ${timeLabel(String(appointmentDetail.record.endAt))}`],
                    ["Visitors", appointmentDetail.record.visitorCount],
                    ["Contact", appointmentDetail.record.customerPhone],
                    ["Email", appointmentDetail.record.customerEmail],
                  ].map(([label, value]) => <div key={String(label)}><dt>{String(label)}</dt><dd>{String(value ?? "—")}</dd></div>)}
                </dl>
              </section>
              {Boolean(appointmentDetail.record.notes) && <section className={s.detailSection}><h4>Notes</h4><p className={s.detailNote}>{String(appointmentDetail.record.notes)}</p></section>}
              <div className={`${s.dialogActions} ${s.detailActions}`}>
                {canManage && appointmentDetail.record.status === "PENDING" && <button className={s.primary} onClick={() => void reservationRequest(`/appointments/${encodeURIComponent(appointmentId)}/confirm`, { method: "POST", body: JSON.stringify({}) }).then((value) => { setAppointmentDetail({ id: appointmentId, ...(value as { record: Record<string, unknown>; events: { action: string; reason?: string | null; createdAt: string }[] }) }); reload(); }).catch((cause: unknown) => showError(cause instanceof Error ? cause.message : "Unable to confirm appointment."))}>Confirm appointment</button>}
                {canManage && ["PENDING", "CONFIRMED"].includes(String(appointmentDetail.record.status)) && <button className={s.dangerButton} onClick={() => { const reason = window.prompt("Reason for cancellation"); if (!reason?.trim()) return; void reservationRequest(`/appointments/${encodeURIComponent(appointmentId)}/cancel`, { method: "POST", body: JSON.stringify({ reason }) }).then((value) => { setAppointmentDetail({ id: appointmentId, ...(value as { record: Record<string, unknown>; events: { action: string; reason?: string | null; createdAt: string }[] }) }); reload(); }).catch((cause: unknown) => showError(cause instanceof Error ? cause.message : "Unable to cancel appointment.")); }}>Cancel appointment</button>}
              </div>
            </div>
          )}
        </Modal>
      )}
      {detailId && (
        <Modal
          title="Reservation details"
          onClose={() => {
            setDetailId(null);
            setDetail(null);
          }}
        >
          {!detail ? (
            <ReservationDetailSkeleton />
          ) : (
            <div className={s.detail}>
              <section className={s.detailSummary}>
                <p className={s.reference}>
                  {String(detail.record.reference ?? detailId)}
                  {detail.record.source === 'PUBLIC_PORTAL' && ' · Client portal'}
                </p>
                <div className={s.detailTitle}>
                  <h3>
                    {String(
                      detail.record.customer_name ?? "Customer not recorded",
                    )}
                  </h3>
                  <span
                    className={`${s.badge} ${statusClass(String(detail.record.status))}`}
                  >
                    {statusLabel(String(detail.record.status))}
                  </span>
                </div>
                <div className={`${s.dialogActions} ${s.detailActions}`}>
                  {canManage && ["PENDING", "CONFIRMED"].includes(String(detail.record.status)) && <button type="button" className={s.secondary} onClick={openEdit}>Edit / extend reservation</button>}
                  {String(detail.record.status) === "PENDING" && canManage && !detail.record.manual_payment_required && <button className={s.primary} onClick={() => void action("approve")} disabled={busy}>Approve</button>}
                  {String(detail.record.status) === "CONFIRMED" && <button onClick={() => void action("check-in")} disabled={busy}>Check in</button>}
                  {String(detail.record.status) === "CHECKED_IN" && <button onClick={() => void action("check-out")} disabled={busy}>Check out</button>}
                  {canManage && ["PENDING", "CONFIRMED"].includes(String(detail.record.status)) && <button className={s.dangerButton} onClick={() => void action("decline-or-cancel")} disabled={busy}>Decline / cancel</button>}
                  {String(detail.record.status) === "CONFIRMED" && canManage && <button onClick={() => void action("no-show")} disabled={busy}>Mark no-show</button>}
                </div>
              </section>
              <section className={s.detailSection}>
                <h4>Reservation details</h4>
                <dl className={s.detailGrid}>
                  {[
                    ["Purpose", detail.record.purpose || "—"],
                    ["Branch Location", detail.record.branchName],
                    ["Type or Services", detail.record.roomName ?? "Unassigned"],
                    [
                      "Starts",
                      detail.record.start_date_time &&
                        `${dateLabel(String(detail.record.start_date_time))} ${timeLabel(String(detail.record.start_date_time))}`,
                    ],
                    [
                      "Ends",
                      detail.record.end_date_time &&
                        `${dateLabel(String(detail.record.end_date_time))} ${timeLabel(String(detail.record.end_date_time))}`,
                    ],
                    ["Guests", detail.record.guest_count],
                  ].map(([label, value]) => (
                    <div key={String(label)}>
                      <dt>{String(label)}</dt>
                      <dd>{String(value ?? "—")}</dd>
                    </div>
                  ))}
                </dl>
              </section>
              <section className={s.detailSection}>
                <h4>Customer details</h4>
                <dl className={s.detailGrid}>
                  {[
                    ["Contact", detail.record.customer_phone],
                    ["Email", detail.record.customer_email],
                    ["Company", detail.record.company_name],
                  ]
                    .filter(([, value]) => value)
                    .map(([label, value]) => (
                      <div key={String(label)}>
                        <dt>{String(label)}</dt>
                        <dd>{String(value)}</dd>
                      </div>
                    ))}
                </dl>
              </section>
              <section className={s.detailSection}>
                <h4>Payment</h4>                {Boolean(detail.record.manual_payment_required)&&<p>This reservation requires independently verified payment. Review its submission from the combined Reservations list.</p>}
                <dl className={s.detailGrid}>
                  <div>
                    <dt>Status</dt>
                    <dd>
                      {statusLabel(
                        String(detail.record.payment_status ?? "UNPAID"),
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>Total</dt>
                    <dd>{money(Number(detail.record.amount))}</dd>
                  </div>
                </dl>
              </section>
              {Boolean(
                detail.record.special_requests || detail.record.notes,
              ) && (
                <section className={s.detailSection}>
                  <h4>Notes and requests</h4>
                  {Boolean(detail.record.special_requests) && (
                    <p className={s.detailNote}>
                      {String(detail.record.special_requests)}
                    </p>
                  )}
                  {Boolean(detail.record.notes) && (
                    <p className={s.detailNote}>
                      {String(detail.record.notes)}
                    </p>
                  )}
                </section>
              )}
              {['PENDING', 'CONFIRMED'].includes(String(detail.record.status)) && detail.events.some(e => e.action === 'CANCELLATION_REQUESTED') && (
                <section className={s.detailSection}>
                  <h4>Client cancellation request — awaiting approval</h4>
                  <p className={s.detailNote}>{detail.events.find(e => e.action === 'CANCELLATION_REQUESTED')?.reason}</p>
                  {canManage && <button className={s.dangerButton} disabled={busy} onClick={() => {
                    setReasonDraft(detail.events.find(e => e.action === 'CANCELLATION_REQUESTED')?.reason ?? 'Client requested cancellation');
                    setReasonAction('cancel');
                  }}>Approve cancellation</button>}
                </section>
              )}
              {canManage && !detail.record.manual_payment_required &&
                Number(detail.record.amount) > 0 &&
                !["CANCELLED", "REJECTED", "PAID"].includes(
                  String(detail.record.payment_status),
                ) &&
                !["CANCELLED", "REJECTED"].includes(
                  String(detail.record.status),
                ) && (
                  <form
                    className={s.paymentForm}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const data = new FormData(e.currentTarget);
                      if (
                        await mutate(
                          `/${encodeURIComponent(detailId)}/payments`,
                          {
                            amount: Number(data.get("amount")),
                            method: data.get("method"),
                            reference: data.get("reference"),
                            note: data.get("note"),
                          },
                        )
                      )
                        setDetail(
                          await reservationRequest<Detail>(
                            `/${encodeURIComponent(detailId)}`,
                          ),
                        );
                    }}
                  >
                    <h4>Record a payment</h4>
                    <p>
                      Records a received payment; this does not charge the
                      customer.
                    </p>
                    <div className={s.formGrid}>
                      <label>
                        <FieldLabel required={true}>Amount (PHP)</FieldLabel>
                        <input
                          name="amount"
                          type="number"
                          min="0.01"
                          step="0.01"
                          required
                        />
                      </label>
                      <label>
                        <FieldLabel required={true}>Method</FieldLabel>
                        <select required name="method">
                          <option value="CASH">Cash</option>
                          <option value="BANK_TRANSFER">Bank transfer</option>
                          <option value="CARD_TERMINAL">Card terminal</option>
                          <option value="OTHER">Other</option>
                        </select>
                      </label>
                      <label>
                        Reference
                        <input name="reference" maxLength={120} />
                      </label>
                      <label>
                        Note
                        <input name="note" maxLength={1000} />
                      </label>
                    </div>
                    <button
                      type="submit"
                      className={s.secondary}
                      disabled={busy}
                    >
                      Record payment
                    </button>
                  </form>
                )}
              {detail.payments.length > 0 && (
                <>
                  <h4>Recorded payments</h4>
                  {detail.payments.map((p, i) => (
                    <p key={i} className={s.history}>
                      {money(p.amount)} · {statusLabel(p.method)} ·{" "}
                      {dateLabel(p.createdAt, { dateStyle: "medium" })}
                    </p>
                  ))}
                </>
              )}
              {detail.customerHistory.length > 0 && (
                <>
                  <h4>Customer reservation history</h4>
                  {detail.customerHistory.map((past, i) => (
                    <p key={i} className={s.history}>
                      {past.reference} ·{" "}
                      {dateLabel(past.startAt, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}{" "}
                      · {statusLabel(past.status)}
                    </p>
                  ))}
                </>
              )}
              <h4>History</h4>
              {detail.events.map((x, i) => (
                <p key={i} className={s.history}>
                  {statusLabel(x.action)} ·{" "}
                  {dateLabel(x.createdAt, {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                  {x.reason ? ` · ${x.reason}` : ""}
                </p>
              ))}
            </div>
          )}
        </Modal>
      )}
      {spaceDialog && (
        <Modal
          title={
            editingSpace ? "Edit reservable space" : "Add reservable space"
          }
          onClose={() => setSpaceDialog(false)}
        >
          <FormLayout
            className={`${s.form} ${s.spaceForm}`}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ok = await mutate(
                editingSpace
                  ? `/spaces/${encodeURIComponent(editingSpace.id)}`
                  : "/spaces",
                {
                  branchId: f.get("branchId"),
                  name: f.get("name"),
                  type: spaceType,
                  roomIds: spaceType === "COMBINED_MEETING_ROOM" ? f.getAll("roomIds").map(String) : [],
                  floor: editingSpace?.floor ?? "",
                  capacity: Number(f.get("capacity")),
                  hourlyRate: spacePricingModel === "HOURLY"
                    ? Number(f.get("hourlyRate") ?? 0)
                    : (editingSpace?.hourlyRate ?? 0),
                  pricingModel: spacePricingModel,
                  ...(spacePricingModel === "PACKAGE" ? {
                    packagePrice: Number(f.get("packagePrice") ?? 0),
                    includedDurationMinutes: Number(f.get("includedDurationMinutes") ?? 240),
                    extensionIntervalMinutes: Number(f.get("extensionIntervalMinutes") ?? 30),
                    extensionPrice: Number(f.get("extensionPrice") ?? 0),
                    maxExtensionMinutes: Number(f.get("maxExtensionMinutes") ?? 0),
                    extensionsAllowed: f.get("extensionsAllowed") === "on",
                  } : {}),
                  isActive: f.get("isActive") === "on",
                  publicBookable: f.get("publicBookable") === "on",
                  imageData: f.get("imageData") || null,
                },
                editingSpace ? "PATCH" : "POST",
              );
              if (ok) setSpaceDialog(false);
            }}
          >
            <fieldset>
              <legend>Space details</legend>
            <label>
              <FieldLabel required={true}>Branch</FieldLabel>
              <select
                name="branchId"
                required
                value={spaceBranchId}
                disabled={Boolean(editingSpace)}
                onChange={(event) => setSpaceBranchId(event.target.value)}
              >
                {branches.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                  </option>
                ))}
              </select>
              {editingSpace && (
                <input
                  type="hidden"
                  name="branchId"
                  value={editingSpace.branchId}
                />
              )}
            </label>
            <label>
              <FieldLabel required={true}>Space name</FieldLabel>
              <input name="name" required defaultValue={editingSpace?.name} />
            </label>
            <div className={s.formGrid} data-form-grid="custom">
              <label>
                <FieldLabel required={true}>Type</FieldLabel>
                <select required name="type" value={spaceType} onChange={(event) => {
                  const nextType = event.target.value;
                  setSpaceType(nextType);
                  if (!editingSpace && nextType === "COWORKING_DESK") setSpacePricingModel("PACKAGE");
                }}>
                  {[
                    "MEETING_ROOM",
                    "COMBINED_MEETING_ROOM",
                    "CONFERENCE_ROOM",
                    "COWORKING_DESK",
                    "PRIVATE_OFFICE",
                    "EVENT_SPACE",
                    "OTHER",
                  ].map((x) => (
                    <option key={x} value={x}>
                      {statusLabel(x)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <FieldLabel required={true}>Capacity</FieldLabel>
                <input
                  name="capacity"
                  required
                  type="number"
                  min="1"
                  defaultValue={editingSpace?.capacity}
                />
              </label>
              <label>
                Pricing model
                <select value={spacePricingModel} onChange={(event) => setSpacePricingModel(event.target.value as "HOURLY" | "PACKAGE")}>
                  <option value="HOURLY">Hourly</option>
                  <option value="PACKAGE">Fixed package with extensions</option>
                </select>
                <small>Existing coworking spaces stay hourly until an administrator changes this setting and saves the space.</small>
              </label>
            </div>
            {spaceType === "COMBINED_MEETING_ROOM" && (
              <label>
                <FieldLabel required={true}>Physical rooms included</FieldLabel>
                <select name="roomIds" multiple required size={Math.min(6, Math.max(2, spaces.filter((space) => space.branchId === spaceBranchId && space.id !== editingSpace?.id && ["MEETING_ROOM", "CONFERENCE_ROOM"].includes(space.type) && space.isActive).length))} defaultValue={editingSpace?.roomIds ?? []}>
                  {spaces.filter((space) => space.branchId === spaceBranchId && space.id !== editingSpace?.id && ["MEETING_ROOM", "CONFERENCE_ROOM"].includes(space.type) && space.isActive).map((space) => (
                    <option key={space.id} value={space.id}>{space.name} · {space.capacity} guests</option>
                  ))}
                </select>
                <small>Select at least two active physical rooms. Their availability is reserved together.</small>
              </label>
            )}
            {spacePricingModel === "HOURLY" ? (
              <label>
                <FieldLabel>Hourly rate (PHP)</FieldLabel>
                <input name="hourlyRate" type="number" min="0" step="0.01" defaultValue={editingSpace?.hourlyRate ?? 0} />
              </label>
            ) : (
              <fieldset>
                <legend>Package and extension pricing (PHP)</legend>
                <p className={s.timeHint}>Set the included time and the price charged for each extension interval. These values are used for new reservations and shown when staff review an edit.</p>
                <div className={s.formGrid} data-form-grid="custom">
                  <label><FieldLabel required={true}>Package price</FieldLabel><input name="packagePrice" type="number" required min="0" step="0.01" defaultValue={editingSpace?.packagePrice ?? 0} /></label>
                  <label><FieldLabel required={true}>Included duration (minutes)</FieldLabel><input name="includedDurationMinutes" type="number" required min="1" max="1440" step="1" defaultValue={editingSpace?.includedDurationMinutes ?? 240} /></label>
                  <label><FieldLabel required={true}>Extension interval (minutes)</FieldLabel><input name="extensionIntervalMinutes" type="number" required min="1" max="1440" step="1" defaultValue={editingSpace?.extensionIntervalMinutes ?? 30} /></label>
                  <label><FieldLabel required={true}>Extension price per interval</FieldLabel><input name="extensionPrice" type="number" required min="0" step="0.01" defaultValue={editingSpace?.extensionPrice ?? 0} /></label>
                  <label><FieldLabel required={true}>Maximum extension (minutes)</FieldLabel><input name="maxExtensionMinutes" type="number" required min="0" max="1440" step="1" defaultValue={editingSpace?.maxExtensionMinutes ?? 0} /></label>
                </div>
                <label className={s.checkbox}><input type="checkbox" name="extensionsAllowed" defaultChecked={editingSpace?.extensionsAllowed ?? false} /> Allow extensions beyond the package duration</label>
              </fieldset>
            )}
            </fieldset>
            <section className={s.spacePhoto} data-form-span="full">
            <h3>Space photo</h3>
            <SpaceImageInput initialImage={editingSpace?.imageData} onProcessing={setSpaceImageProcessing} />
            </section>
            <section className={s.spaceOptions} data-form-span="full">
            <h3>Booking options</h3>
            <label className={s.checkbox}>
              <input type="checkbox" name="publicBookable" defaultChecked={editingSpace?.publicBookable ?? false} />
              Allow public client reservations (meeting rooms and coworking only)
            </label>
            <label className={s.checkbox}>
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={editingSpace?.isActive ?? true}
              />{" "}
              Available for reservations
            </label>
            </section>
            <div className={s.dialogActions}>
              <button type="button" className={s.secondary} disabled={busy} onClick={() => setSpaceDialog(false)}>Cancel</button>
              <button className={s.primary} disabled={busy || spaceImageProcessing}>
                Save space
              </button>
            </div>
          </FormLayout>
        </Modal>
      )}
      {blockSpace && (
        <Modal
          title={`Block ${blockSpace.name}`}
          onClose={() => setBlockSpace(null)}
        >
          <FormLayout
            className={s.form}
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const ok = await mutate(
                `/spaces/${encodeURIComponent(blockSpace.id)}/blocks`,
                {
                  startAt: manilaIso(
                    String(f.get("date")),
                    String(f.get("start")),
                  ),
                  endAt: manilaIso(String(f.get("date")), String(f.get("end"))),
                  reason: f.get("reason"),
                },
              );
              if (ok) setBlockSpace(null);
            }}
          >
            <p>Reservations cannot be created during this maintenance period.</p>
            <div className={s.formGrid}>
              <label>
                <FieldLabel required={true}>Date</FieldLabel>
                <input type="date" name="date" required defaultValue={date} />
              </label>
              <label>
                <FieldLabel required={true}>Start</FieldLabel>
                <input type="time" name="start" required defaultValue="09:00" />
              </label>
              <label>
                <FieldLabel required={true}>End</FieldLabel>
                <input type="time" name="end" required defaultValue="10:00" />
              </label>
            </div>
            <label>
              <FieldLabel required={true}>Reason</FieldLabel>
              <input name="reason" required maxLength={1000} />
            </label>
            <div className={s.dialogActions}>
              <button type="submit" className={s.primary} disabled={busy}>
                Block time
              </button>
            </div>
          </FormLayout>
        </Modal>
      )}
    </main>
  );
}
