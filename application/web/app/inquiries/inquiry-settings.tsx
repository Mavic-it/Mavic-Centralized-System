"use client";
import { FormLayout } from "@/app/components/ui/form-layout";
import { useState } from "react";
import { inquiryApi, type Lookup, type Metadata, label } from "./types";
import css from "./workspace.module.css";
import { InquiryReminderPolicy } from "./inquiry-reminder-policy";

export function InquirySettings({
  meta,
  onSaved,
}: {
  meta: Metadata;
  onSaved: () => void;
}) {
  const [editing, setEditing] = useState<Lookup | null>(null),
    [kind, setKind] = useState("SERVICE"),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  if (!meta.permissions.settings)
    return <div role="alert">Inquiry settings access is required.</div>;
  if (!meta.permissions.manageSettings)
    return (
      <div className={css.settingsSections}>
        <InquiryReminderPolicy meta={meta} />
        <LookupTable lookups={meta.lookups} />
      </div>
    );
  return (
    <div className={css.settingsSections}>
      <InquiryReminderPolicy meta={meta} />
      <FormLayout
        key={editing?.id ?? kind}
        className={css.lookupForm}
        density="compact"
        onSubmit={async (e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          setBusy(true);
          setError("");
          try {
            await inquiryApi(
              `/settings${editing ? `/${editing.id}` : ""}`,
              {
                kind: editing?.kind ?? kind,
                label: f.get("label"),
                position: Number(f.get("position")),
                active: f.get("active") === "on",
                reservable: f.get("reservable") === "on",
              },
              editing ? "PATCH" : "POST",
            );
            setEditing(null);
            onSaved();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>{editing ? "Edit value" : "Add lookup value"}</h2>
        {error && (
          <div role="alert" className={css.error}>
            {error}
          </div>
        )}
        <div
          className={`${css.fields} ${css.lookupFields}`}
          data-form-grid="custom"
        >
          <label>
            Category
            <select
              value={editing?.kind ?? kind}
              disabled={!!editing}
              onChange={(e) => setKind(e.target.value)}
            >
              {["SERVICE", "CHANNEL", "SOURCE", "ACTION", "LOST_REASON"].map(
                (v) => (
                  <option key={v} value={v}>
                    {label(v)}
                  </option>
                ),
              )}
            </select>
          </label>
          <label>
            Label <span aria-hidden="true">*</span>
            <input
              name="label"
              required
              maxLength={150}
              defaultValue={editing?.label}
            />
          </label>
          <label>
            Order
            <input
              name="position"
              type="number"
              min={0}
              max={10000}
              defaultValue={editing?.position ?? 0}
            />
          </label>
          <div className={`${css.checks} ${css.lookupChecks}`}>
            <label>
              <input
                name="active"
                type="checkbox"
                defaultChecked={editing?.active ?? true}
              />
              Active
            </label>
            {(editing?.kind ?? kind) === "SERVICE" && (
              <label>
                <input
                  name="reservable"
                  type="checkbox"
                  defaultChecked={editing?.reservable ?? false}
                />
                Reservable
              </label>
            )}
          </div>
        </div>
        <div className={css.actions}>
          <button disabled={busy}>Save value</button>
          {editing && (
            <button type="button" onClick={() => setEditing(null)}>
              Cancel editing
            </button>
          )}
        </div>
      </FormLayout>
      <LookupTable
        key={meta.lookups.length}
        lookups={meta.lookups}
        onEdit={setEditing}
      />
    </div>
  );
}

function LookupTable({
  lookups,
  onEdit,
}: {
  lookups: Lookup[];
  onEdit?: (lookup: Lookup) => void;
}) {
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(lookups.length / pageSize));
  const firstIndex = (page - 1) * pageSize;
  const pageLookups = lookups.slice(firstIndex, firstIndex + pageSize);
  const firstValue = lookups.length ? firstIndex + 1 : 0;
  const lastValue = Math.min(firstIndex + pageSize, lookups.length);

  return (
    <section className={css.lookupTablePanel} aria-labelledby="lookup-values-title">
      <header className={css.lookupTableHeader}>
        <div>
          <h2 id="lookup-values-title">Lookup values</h2>
          <p>
            {onEdit
              ? "Deactivate values to preserve historical references."
              : "Your access is view only."}
          </p>
        </div>
        <span className={css.lookupTotal}>
          {lookups.length.toLocaleString()} values
        </span>
      </header>
      <div data-table-scroll=""
        className={`${css.scroll} ${css.lookupScroll}`}
        role="region"
        aria-label="Lookup values table"
        tabIndex={0}
      >
        <table data-table-design="standard" className={`${css.table} ${css.lookupTable}`}>
          <caption className="visually-hidden">Inquiry lookup values</caption>
          <thead>
            <tr>
              {(onEdit
                ? ["Category", "Label", "Order", "State", "Action"]
                : ["Category", "Label", "State"]
              ).map((heading) => (
                <th key={heading} scope="col">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pageLookups.length ? (
              pageLookups.map((lookup) => (
                <tr key={lookup.id}>
                  <td>{label(lookup.kind)}</td>
                  <td>
                    {lookup.label}
                    {lookup.reservable ? " · Reservable" : ""}
                  </td>
                  {onEdit && <td>{lookup.position}</td>}
                  <td>{lookup.active ? "Active" : "Inactive"}</td>
                  {onEdit && (
                    <td>
                      <button
                        className={css.lookupEdit}
                        type="button"
                        onClick={() => onEdit(lookup)}
                      >
                        Edit
                      </button>
                    </td>
                  )}
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={onEdit ? 5 : 3}>No lookup values yet.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {pageCount > 1 && (
        <nav data-table-pagination="" className={css.lookupPagination} aria-label="Lookup value pages">
          <span>
            Showing {firstValue.toLocaleString()}–{lastValue.toLocaleString()} of{" "}
            {lookups.length.toLocaleString()} values
          </span>
          <div>
            <button
              type="button"
              disabled={page <= 1}
              aria-label="Previous lookup values page"
              onClick={() => setPage((current) => current - 1)}
            >
              Previous
            </button>
            <span aria-current="page">
              {page} / {pageCount}
            </span>
            <button
              type="button"
              disabled={page >= pageCount}
              aria-label="Next lookup values page"
              onClick={() => setPage((current) => current + 1)}
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
