"use client";

import { useState, type ReactNode } from "react";
import { FieldLabel } from "./field-label";
import {
  EMPLOYMENT_OPTIONS,
  employmentTypeLabel,
} from "./employee-employment-options";

export function EmployeeEmploymentFields({
  initialType = "",
  probationEndDate,
  evaluationDueDate,
  labelClassName,
  children,
}: {
  initialType?: string;
  probationEndDate?: string | null;
  evaluationDueDate?: string | null;
  labelClassName?: string;
  children?: ReactNode;
}) {
  const [type, setType] = useState(initialType);
  const isLegacy =
    initialType &&
    !EMPLOYMENT_OPTIONS.some((option) => option.value === initialType);
  return (
    <>
      <label>
        <FieldLabel required className={labelClassName}>
          Employment type
        </FieldLabel>
        <select
          name="employmentType"
          required
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          <option value="" disabled>
            Select employment type
          </option>
          {isLegacy && (
            <option value={initialType}>
              {employmentTypeLabel(initialType)} (existing)
            </option>
          )}
          {EMPLOYMENT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {children}
      {type === "PROBATIONARY" && (
        <>
          <label>
            <FieldLabel required className={labelClassName}>
              Probation end date
            </FieldLabel>
            <input
              name="probationEndDate"
              type="date"
              required
              defaultValue={probationEndDate ?? ""}
            />
          </label>
          <label>
            <FieldLabel required className={labelClassName}>
              Evaluation due date
            </FieldLabel>
            <input
              name="evaluationDueDate"
              type="date"
              required
              defaultValue={evaluationDueDate ?? ""}
            />
          </label>
        </>
      )}
    </>
  );
}
