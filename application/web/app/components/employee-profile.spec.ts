import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const workspace = readFileSync(
  new URL("./people-workspace.tsx", import.meta.url),
  "utf8",
);
const services = readFileSync(
  new URL("./people-workspace-services.ts", import.meta.url),
  "utf8",
);
const profileCard = readFileSync(
  new URL("./employee-hr-profile-card.tsx", import.meta.url),
  "utf8",
);

describe("employee profile record normalization", () => {
  it("provides a safe display name when the API omits an employee name", () => {
    expect(services).toContain('name: employee.name ?? "Unnamed employee"');
  });

  it("updates the employee cache immediately after a successful save", () => {
    expect(workspace).toMatch(
      /queryClient\.setQueryData\(\s*employeeQueryKey,\s*currentEmployee\s*\?\s*mergeWorkspaceEmployee\(currentEmployee, updatedEmployee\)/,
    );
    expect(workspace).toContain(
      'queryClient.invalidateQueries({ queryKey: ["employees"] })',
    );
    expect(workspace).toContain(
      "queryClient.invalidateQueries({ queryKey: employeeQueryKey })",
    );
  });

  it("edits employee name parts separately and hydrates them from the HR profile", () => {
    expect(workspace).toContain('name="firstName"');
    expect(workspace).toContain('name="middleName"');
    expect(workspace).toContain('name="lastName"');
    expect(workspace).toContain('name="suffix"');
    const identitySection = workspace.slice(
      workspace.indexOf('<legend>Identity &amp; contact</legend>'),
      workspace.indexOf('<legend>Work assignment</legend>'),
    );
    expect(identitySection).not.toContain('name="name"');
    expect(workspace).toContain("employeeHrProfileQuery.data?.firstName");
    expect(workspace).toContain("employeeHrProfileQuery.data?.middleName");
    expect(workspace).toContain("employeeHrProfileQuery.data?.lastName");
    expect(workspace).toContain("employeeHrProfileQuery.data?.suffix");
    expect(workspace).toContain('queryKey: ["employee-hr-profile", employeeId]');
  });

  it("saves employee and HR profile fields from one dirty-tracked form", () => {
    const modalStart = workspace.indexOf(
      'aria-labelledby="edit-employee-title"',
    );
    const modalEnd = workspace.indexOf("</Modal>", modalStart);
    const editor = workspace.slice(modalStart, modalEnd);
    const formStart = workspace.indexOf("<FormLayout", modalStart);
    const formEnd = workspace.indexOf("</FormLayout>", formStart);
    const form = workspace.slice(formStart, formEnd);

    expect(editor).not.toContain('role="tablist"');
    expect(form).toContain("<EmployeeHrProfileCard");
    expect(form).toContain("buildEmployeeUpdatePayload(");
    expect(form).toContain("onChange={employeeDetailsForm.onChange}");
    expect(editor).toContain("!employeeDetailsForm.isDirty");
    expect(editor).toContain("!employeeHrProfileReady");
    expect(workspace).toContain("closeEmployeeEditor();");
    expect(profileCard).toContain("profileMutation.isPending || !profileFormDirty.isDirty");
    expect(profileCard).toContain("if (editorMode) {");
  });

  it("asks before discarding a dirty employee-editor form", () => {
    expect(workspace).toContain("Discard unsaved changes?");
    expect(workspace).toContain("Closing the employee editor will discard your unsaved changes.");
  });
});

describe("employee file section layout", () => {
  it("shows employment work information by default and switches sections from buttons", () => {
    expect(workspace).toContain("const activeProfileSection");
    expect(workspace).toContain(
      'requestedProfileSection as EmployeeProfileSectionId',
    );
    expect(workspace).toContain(
      'section: id === "work-information" ? null : id',
    );
    expect(workspace).toContain('title="Employment & HR Profile"');
    expect(workspace).toContain('label="Employee file sections"');
    expect(workspace).toContain("selectEmployeeProfileSection(id as EmployeeProfileSectionId)");
    expect(workspace).toContain("<EmployeeHrProfileCard");
    expect(workspace).toContain("embedded");
    expect(workspace).not.toContain('label: "Available balance"');
    expect(workspace).not.toContain('label: "Recent check-ins"');
    const sections = workspace.slice(workspace.indexOf('const profileSections:'),workspace.indexOf('const profileSections:')+700);
    expect(sections.indexOf('label: "Assignment history"')).toBeGreaterThan(sections.indexOf('restrictedEmployeeProfileSections'));

  });

  it("keeps restricted profile sections out of the section list for IT admins", () => {
    expect(workspace).toMatch(
      /role !== "IT_ADMIN"\s*\?\s*restrictedEmployeeProfileSections/,
    );
    expect(workspace).not.toContain('label: "HR profile"');
  });

  it("places the employee edit action in the employment work information card", () => {
    expect(workspace).toMatch(
      /title="Employment & HR Profile"[\s\S]*?aside=\{[\s\S]*?Edit employee/,
    );
    const heroActionsStart = workspace.indexOf("accountActions");
    const heroEnd = workspace.indexOf("</section>", heroActionsStart);
    expect(workspace.slice(heroActionsStart, heroEnd)).not.toContain(
      "Edit profile",
    );
  });
});

describe("My portal section layout", () => {
  it("opens personal and employment details and provides each portal section", () => {
    expect(workspace).toContain("portalSectionFromSearchParam");
    expect(workspace).toContain('label="My profile sections"');
    expect(workspace).toContain('label: "Employment & HR Profile"');
    expect(workspace).not.toContain('label: "My requests"');
    expect(workspace).not.toContain('label: "Schedule & attendance"');
    expect(workspace).toContain('label: "Payslips"');
    expect(workspace).toContain('label: "Documents"');
    expect(workspace).not.toContain('label: "Announcements & notifications"');
    expect(workspace).toContain('router.push(`/me?section=${id}`');
  });
});
