"use client";
import type { Collection, Inquiry, Metadata } from "./types";
import { label } from "./types";
import css from "./workspace.module.css";

export function InquiryList({
  data,
  meta,
  view,
  onOpen,
  selected,
  onSelect,
  page,
  onPage,
}: {
  data: Collection;
  meta: Metadata;
  view: "table" | "cards";
  onOpen: (id: string) => void;
  selected: string[];
  onSelect: (ids: string[]) => void;
  page: number;
  onPage: (p: number) => void;
}) {
  const services = (inquiry: Inquiry) =>
    inquiry.serviceIds
      .map(
        (id) =>
          meta.lookups.find((lookup) => lookup.id === id)?.label ??
          "Historical service",
      )
      .join(", ");

  if (!data.items.length) {
    return (
      <div className={css.empty} role="status">
        <h2>No inquiries found</h2>
        <p>Try changing the search or filters to see more results.</p>
      </div>
    );
  }

  const pageCount = Math.max(1, Math.ceil(data.total / data.pageSize));
  const firstItem = (page - 1) * data.pageSize + 1;
  const lastItem = Math.min(page * data.pageSize, data.total);

  return (
    <>
      <p className={css.listSummary}>
        <span>
          Showing {firstItem.toLocaleString()}–{lastItem.toLocaleString()} of{" "}
          {data.total.toLocaleString()} inquiries
        </span>
        {view === "cards" && (
          <span>Cards show this page of results.</span>
        )}
      </p>
      {view === "cards" ? (
        <div className={css.cardGrid} role="region" aria-label="Inquiry cards">
          {data.items.map((item) => (
            <button
              className={css.inquiryCard}
              type="button"
              key={item.id}
              aria-label={`Open inquiry ${item.clientName}, reference ${item.reference}, status ${label(item.status)}, service ${services(item) || "No services listed"}, branch ${item.branchName}, assigned to ${item.assignedStaffName ?? "Unassigned"}, date ${item.inquiryDate ?? "Date needs review"}, ${label(item.priority)} priority`}
              onClick={() => onOpen(item.id)}
            >
              <span className={css.cardTop}>
                <small className={css.cardReference}>{item.reference}</small>
                <span
                  className={`${css.badge} ${css.cardStatus}`}
                  data-status={item.status}
                >
                  {label(item.status)}
                </span>
              </span>
              <strong className={css.cardTitle}>{item.clientName}</strong>
              <span className={css.cardServices}>
                {services(item) || "No services listed"}
              </span>
              <span className={css.cardMeta}>
                <span>
                  <small>Branch</small>
                  {item.branchName}
                </span>
                <span>
                  <small>Assigned to</small>
                  {item.assignedStaffName ?? "Unassigned"}
                </span>
              </span>
              <span className={css.cardFooter}>
                <small>{item.inquiryDate ?? "Date needs review"}</small>
                <small>{label(item.priority)} priority</small>
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div data-table-scroll=""
          className={css.scroll}
          role="region"
          aria-label="Inquiry table"
          tabIndex={0}
        >
          <table data-table-design="standard" className={css.table}>
            <caption className="visually-hidden">Inquiry records</caption>
            <thead>
              <tr>
                <th scope="col">
                  {meta.permissions.archive && (
                    <input
                      className={css.rowCheckbox}
                      aria-label="Select this page"
                      type="checkbox"
                      checked={data.items.every((item) =>
                        selected.includes(item.id),
                      )}
                      onChange={(event) =>
                        onSelect(
                          event.target.checked
                            ? data.items.map((item) => item.id)
                            : [],
                        )
                      }
                    />
                  )}
                </th>
                {[
                  "Reference / Client",
                  "Inquiry date",
                  "Handling branch",
                  "Services",
                  "Status",
                  "Assigned staff",
                ].map((heading) => (
                  <th scope="col" key={heading}>
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.items.map((item) => (
                <tr
                  key={item.id}
                  className={css.clickableRow}
                  onClick={() => onOpen(item.id)}
                >
                  <td>
                    {meta.permissions.archive && (
                      <input
                        className={css.rowCheckbox}
                        aria-label={`Select ${item.reference}`}
                        type="checkbox"
                        checked={selected.includes(item.id)}
                        onClick={(event) => event.stopPropagation()}
                        onChange={(event) =>
                          onSelect(
                            event.target.checked
                              ? [...selected, item.id]
                              : selected.filter((id) => id !== item.id),
                          )
                        }
                      />
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className={css.link}
                      onClick={(event) => {
                        event.stopPropagation();
                        onOpen(item.id);
                      }}
                    >
                      {item.clientName}
                    </button>
                    <small>{item.reference}</small>
                  </td>
                  <td>{item.inquiryDate ?? "Needs review"}</td>
                  <td>{item.branchName}</td>
                  <td>{services(item) || "Unclassified"}</td>
                  <td>
                    <span className={css.badge} data-status={item.status}>
                      {label(item.status)}
                    </span>
                    {item.legacyOutcome && (
                      <small>Legacy {label(item.legacyOutcome)}</small>
                    )}
                  </td>
                  <td>
                    {item.assignedStaffName ?? "Unassigned"}
                    <small>{label(item.priority)} priority</small>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <nav className={css.actions} aria-label="Inquiry pages">
        <span className={css.pageStatus}>
          Page {page} of {pageCount}
        </span>
        <div className={css.pageButtons}>
          <button
            type="button"
            aria-label="Previous inquiry page"
            disabled={page <= 1}
            onClick={() => onPage(page - 1)}
          >
            Previous
          </button>
          <button
            type="button"
            aria-label="Next inquiry page"
            disabled={page >= pageCount}
            onClick={() => onPage(page + 1)}
          >
            Next
          </button>
        </div>
      </nav>
    </>
  );
}
