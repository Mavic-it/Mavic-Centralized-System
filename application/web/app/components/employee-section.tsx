import type { ComponentType, ReactNode } from "react";
import styles from "./employee-section.module.css";

export function EmployeeSectionHeader({ title, description, icon: Icon, aside, id }: {
  title: string;
  description: string;
  icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  aside?: ReactNode;
  id?: string;
}) {
  return <header className={styles.header} data-employee-section-header>
    <div className={styles.heading}>
      <span className={styles.icon}><Icon size={20} aria-hidden={true} /></span>
      <div><h2 id={id}>{title}</h2><p>{description}</p></div>
    </div>
    {aside && <div className={styles.actions}>{aside}</div>}
  </header>;
}

export function EmployeeSectionEmpty({ title, description, icon: Icon, action }: {
  title: string;
  description: string;
  icon: ComponentType<{ size?: number; "aria-hidden"?: boolean }>;
  action?: ReactNode;
}) {
  return <div className={styles.empty} role="status">
    <span className={styles.icon}><Icon size={22} aria-hidden={true} /></span>
    <strong>{title}</strong><p>{description}</p>{action}
  </div>;
}
