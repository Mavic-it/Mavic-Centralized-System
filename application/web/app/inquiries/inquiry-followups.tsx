"use client";
import { useState } from "react";
import type { ReactNode } from "react";
import { useRememberedView } from "../lib/use-remembered-view";
import type { InquiryTask } from "./types";
import { label } from "./types";
import css from "./workspace.module.css";
import layout from "./inquiry-followups.module.css";
import { CalendarCheck2 } from "lucide-react";
const FOLLOW_UP_VIEWS = ["list", "day", "week", "month"] as const;
export function InquiryFollowUps({
  tasks,
  userId,
  onOpen,
  queue,
  onQueue,
  total,
  page,
  onPage,
  exportControl,
}: {
  tasks: InquiryTask[];
  userId: string;
  onOpen: (id: string) => void;
  queue: string;
  onQueue: (queue: string) => void;
  total: number;
  page: number;
  onPage: (page: number) => void;
  exportControl?: ReactNode;
}) {
  const [view, setView] = useRememberedView(
    "inquiry-followups",
    "list",
    FOLLOW_UP_VIEWS,
  );
  const [date, setDate] = useState(() => new Date().toLocaleDateString("en-CA"));
  const now = new Date();
  const day = (s: string) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(
      new Date(s),
    );
  const visible = tasks.filter((t) =>
    queue === "cancelled"
      ? t.status === "CANCELLED"
      : queue === "completed"
        ? t.status === "COMPLETED"
        : t.status === "OPEN" &&
          (queue === "mine"
            ? t.assignedStaffId === userId
            : queue === "overdue"
              ? +new Date(t.dueAt) < +now
              : queue === "today"
                ? day(t.dueAt) === day(now.toISOString())
                : queue === "upcoming"
                  ? +new Date(t.dueAt) >= +now
                  : true),
  );
  const anchor = new Date(`${date}T12:00:00`),
    start = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  start.setDate(start.getDate() - start.getDay());
  const days = Array.from(
    { length: view === "day" ? 1 : view === "week" ? 7 : 42 },
    (_, n) => {
      const d = new Date(view === "month" ? start : anchor);
      if (view === "week") d.setDate(d.getDate() - d.getDay());
      d.setDate(d.getDate() + n);
      return d;
    },
  );
  return (
    <div className={layout.workspace}>
      <div className={layout.toolbar}>
        <div className={layout.filters}>
        <label>
          Queue
          <select value={queue} onChange={(e) => onQueue(e.target.value)}>
            {["mine", "team", "today", "upcoming", "overdue", "completed"].map(
              (v) => (
                <option key={v} value={v}>
                  {label(v)}
                </option>
              ),
            )}
          </select>
        </label>
        <label>
          View
          <select
            value={view}
            onChange={(event) => {
              const nextView = FOLLOW_UP_VIEWS.find(
                (candidate) => candidate === event.target.value,
              );
              if (nextView) setView(nextView);
            }}
          >
            {["list", "day", "week", "month"].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {view !== "list" && (
          <label>
            Date
            <input
              type="date"
              value={date}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
            />
          </label>
        )}
        </div>
        {exportControl && <div className={layout.export}>{exportControl}</div>}
      </div>
      <div className={layout.summary}>
        <strong>{total} {total === 1 ? "follow-up" : "follow-ups"} in the selected inquiry cohort</strong>
        <p>Times display on your device. Queues use Philippine dates.{view !== "list" && " Calendar shows the current page of results."}</p>
      </div>
      {view === "list" ? (
        <div data-table-scroll="" tabIndex={0} role="region" aria-label="Scrollable table results" className={css.scroll}>
          <table data-table-design="standard" className={`${css.table} ${layout.table}`} aria-label="Inquiry follow-ups">
            <colgroup><col style={{ width: "23%" }} /><col style={{ width: "29%" }} /><col style={{ width: "19%" }} /><col style={{ width: "17%" }} /><col style={{ width: "12%" }} /></colgroup>
            <thead>
              <tr>
                {["Inquiry", "Next action", "Due", "Assignee", "Status"].map(
                  (h) => (
                    <th key={h} scope="col">
                      {h}
                    </th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((t) => (
                <tr key={t.id}>
                  <td>
                    <button
                      className={css.link}
                      onClick={() => t.inquiryId && onOpen(t.inquiryId)}
                    >
                      {t.clientName}
                      <small>{t.reference}</small>
                    </button>
                  </td>
                  <td>{t.description || "No next action added"}</td>
                  <td><span className={layout.due}>{new Date(t.dueAt).toLocaleDateString()}<small>{new Date(t.dueAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</small></span></td>
                  <td>{t.assignedStaffName || "Unassigned"}</td>
                  <td><span className={layout.status}>{label(t.status)}</span></td>
                </tr>
              ))}
              {!visible.length && <tr><td colSpan={5}><div className={layout.empty} role="status"><CalendarCheck2 size={24} aria-hidden="true" /><strong>No follow-ups in this queue</strong><p>{total ? "Try another queue to view the available follow-ups." : "Scheduled follow-ups will appear here when added to an inquiry."}</p></div></td></tr>}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={css.scroll}>
          <div
            className={css.calendar}
            style={
              view === "day"
                ? { gridTemplateColumns: "1fr", minWidth: 0 }
                : undefined
            }
          >
            {days.map((d) => (
              <section className={css.day} key={d.toISOString()}>
                <strong>
                  {d.toLocaleDateString(undefined, {
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  })}
                </strong>
                {visible
                  .filter((t) => day(t.dueAt) === d.toLocaleDateString("en-CA"))
                  .map((t) => (
                    <button
                      key={t.id}
                      onClick={() => t.inquiryId && onOpen(t.inquiryId)}
                    >
                      {t.clientName} · {t.description}
                    </button>
                  ))}
              </section>
            ))}
          </div>
        </div>
      )}
      <nav data-table-pagination="" className={layout.pagination} aria-label="Follow-up pages">
        <span>Page {page} of {Math.max(1, Math.ceil(total / 20))}</span>
        <div>
        <button disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </button>
        <button disabled={page * 20 >= total} onClick={() => onPage(page + 1)}>
          Next
        </button>
        </div>
      </nav>
    </div>
  );
}
