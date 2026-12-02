"use client";
import { EmployeeScheduleLoading } from "../components/employee-section-loading";

import { useQuery } from "@tanstack/react-query";
import EmployeeWorkScheduleCard from "../components/employee-work-schedule-card";
import { hrRequest } from "../components/people-workspace-services";
import type { WorkspaceRole } from "../data/people";
import styles from "./workspace.module.css";
import { Notice } from "../components/ui/notice";

export function MyWorkSchedule({ role }: { role: WorkspaceRole }) {
  const employee = useQuery({
    queryKey: ["attendance-own-employee"],
    queryFn: () => hrRequest<{ id: string }>("employees", "/me"),
  });
  if (employee.isPending) return <EmployeeScheduleLoading />;
  if (employee.isError) return <Notice tone="error" title="Employee record could not be loaded" actions={<button className={styles.secondaryButton} type="button" onClick={() => void employee.refetch()}>Retry</button>}>{employee.error.message}</Notice>;
  if (!employee.data?.id) return <Notice tone="warning" title="Employee profile not linked">Ask HR to link your employee record to view your work schedule.</Notice>;
  return <EmployeeWorkScheduleCard employeeId={employee.data.id} role={role} readOnly />;
}
