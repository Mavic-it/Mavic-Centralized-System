import { CancellationForm } from '@/components/booking/cancellation';
export default function CancelPage() {
  return <section className="section booking-page"><div className="page-heading"><p className="eyebrow">MANAGE YOUR BOOKING</p><h1>Request to cancel your booking</h1><p>Enter or paste your booking reference. Your booking stays active until the team at your chosen location approves the request.</p></div><CancellationForm /></section>;
}
