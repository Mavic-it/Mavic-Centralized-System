"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2 } from "lucide-react";
import { api, BookingError } from "@/lib/api";
import { createBookingKey } from "@/lib/booking-key";
import type { Branch } from "@/types/booking";

const todayManila = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const appointmentTypes = [
  ["INQUIRY", "General inquiry"], ["OCULAR", "Ocular visit"],
  ["OFFICE_VISIT", "Office visit"], ["FACILITY_TOUR", "Facility tour"],
  ["CLIENT_CONSULTATION", "Client consultation"], ["OTHER", "Other"],
];

export default function AppointmentPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState("");
  const [appointmentType, setAppointmentType] = useState("OFFICE_VISIT");
  const [date, setDate] = useState(todayManila);
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("10:30");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [visitors, setVisitors] = useState("1");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<{ reference: string; status: string; branchName: string } | null>(null);
  const [accepted, setAccepted] = useState(false);
  const submissionKey = useRef<{ fingerprint: string; key: string } | null>(null);

  useEffect(() => {
    let active = true;
    api.branches().then((rows) => { if (active) { setBranches(rows); setBranchId(rows[0]?.id ?? ""); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Unable to load locations."); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!branchId || end <= start) { setError("Choose a location and an end time after the start time."); return; }
    if (!accepted) { setError("Please accept the booking terms and privacy notice."); return; }
    setBusy(true);
    try {
      const payload = {
        branchId, appointmentType, customerName: name.trim(), customerEmail: email.trim().toLowerCase(),
        customerPhone: phone.trim(), startAt: `${date}T${start}:00+08:00`, endAt: `${date}T${end}:00+08:00`,
        visitorCount: Number(visitors), notes: notes.trim(),
      };
      const fingerprint = JSON.stringify(payload);
      const key = submissionKey.current?.fingerprint === fingerprint
        ? submissionKey.current.key
        : createBookingKey();
      submissionKey.current = { fingerprint, key };
      const result = await api.submitAppointment({
        ...payload, idempotencyKey: key,
      });
      setReceipt(result);
    } catch (cause) {
      setError(cause instanceof BookingError ? cause.message : "Unable to send your appointment request.");
    } finally { setBusy(false); }
  }

  return <section className="section booking-page">
    <Link className="back" href="/"><ArrowLeft size={16} /> Back to MSPACES</Link>
    <div className="page-heading"><p className="eyebrow">VISIT MSPACES</p><h1>Request an appointment</h1><p>Schedule an inquiry, ocular visit, consultation or tour. No room is reserved unless our team assigns one.</p></div>
    {receipt ? <section className="panel" role="status"><div className="panel-heading"><CheckCircle2 size={24} /><h2>Request received</h2></div><p>Your appointment request at {receipt.branchName} is {receipt.status.toLowerCase()}. The reference is <strong>{receipt.reference}</strong>.</p><p>Our team will contact you to confirm the time.</p><Link className="button" href="/">Return to MSPACES <ArrowRight size={18} /></Link></section> : <form className="panel appointment-form" onSubmit={(event) => void submit(event)}>
      <div className="panel-heading"><CalendarDays size={24} /><h2>Appointment details</h2></div>
      <div className="form-grid">
        <label className="field"><span>Location <b>*</b></span><select required value={branchId} onChange={(event) => setBranchId(event.target.value)}><option value="">Select a location</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}</select></label>
        <label className="field"><span>Appointment type <b>*</b></span><select required value={appointmentType} onChange={(event) => setAppointmentType(event.target.value)}>{appointmentTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <label className="field"><span>Date <b>*</b></span><input required type="date" min={todayManila()} value={date} onChange={(event) => setDate(event.target.value)} /></label>
        <label className="field"><span>Start time <b>*</b></span><input required type="time" value={start} onChange={(event) => setStart(event.target.value)} /></label>
        <label className="field"><span>End time <b>*</b></span><input required type="time" value={end} onChange={(event) => setEnd(event.target.value)} /></label>
        <label className="field"><span>Visitors <b>*</b></span><input required min="1" max="10000" type="number" value={visitors} onChange={(event) => setVisitors(event.target.value)} /></label>
        <label className="field"><span>Full name <b>*</b></span><input required minLength={2} maxLength={200} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="field"><span>Email <b>*</b></span><input required type="email" maxLength={320} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label className="field"><span>Contact number <b>*</b></span><input required minLength={8} maxLength={50} autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} /></label>
        <label className="field"><span>Notes</span><textarea maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
      </div>
      <p className="fine-print">Times use Philippine Time (UTC+8). Appointment requests are pending until confirmed by the location team.</p>
      <label className="consent"><input type="checkbox" checked={accepted} disabled={busy} onChange={(event) => setAccepted(event.target.checked)} /><span>I have reviewed and accept the <Link className="text-link" href="/policies">booking terms and privacy notice</Link>.</span></label>
      {error && <p className="notice" role="alert">{error}</p>}
      <div className="form-actions"><button className="button" disabled={busy || !branches.length || !accepted}>{busy ? "Sending request…" : "Request appointment"} <ArrowRight size={18} /></button></div>
    </form>}
  </section>;
}
