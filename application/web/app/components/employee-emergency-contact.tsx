"use client";

import { Pencil, Phone } from "lucide-react";
import type { WorkspaceEmployee } from "../data/people";
import contentStyles from "./employee-content.module.css";
import { EmployeeSectionHeader } from "./employee-section";

const displayValue = (value: string) => value?.trim() || "Not provided";

function PhoneValue({ value }: { value: string }) {
  const phone = displayValue(value);
  const dial = phone === "Not provided" ? "" : phone.replace(/[^\d+]/g, "");
  return dial ? <a href={`tel:${dial}`}>{phone}</a> : <>{phone}</>;
}

export function EmployeeEmergencyContact({
  employee,
  onEdit,
  id,
}: {
  employee: WorkspaceEmployee;
  onEdit: () => void;
  id?: string;
}) {
  const contact = employee.emergencyContact;
  return (
    <section id={id} className={`${contentStyles.panel} ${contentStyles.contactPanel}`} data-employee-panel data-employee-section aria-label="Emergency contact">
      <EmployeeSectionHeader
        title="Emergency contact"
        description="Emergency contact details and employee phone number."
        icon={Phone}
        aside={
          <button className={contentStyles.button} onClick={onEdit} type="button" aria-label="Edit emergency contact">
            <Pencil size={15} aria-hidden="true" />
            Edit contact
          </button>
        }
      />
      <dl className={contentStyles.contactDetails}>
        <div><dt>Contact name</dt><dd>{displayValue(contact.name)}</dd></div>
        <div><dt>Relationship</dt><dd>{displayValue(contact.relationship)}</dd></div>
        <div><dt>Contact phone</dt><dd><PhoneValue value={contact.phone} /></dd></div>
        <div><dt>Employee phone</dt><dd><PhoneValue value={employee.phone} /></dd></div>
      </dl>
    </section>
  );
}
