import type { ReactNode } from "react";
import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import styles from "./notice.module.css";

export function Notice({
  title,
  children,
  tone = "info",
  actions,
}: {
  title: string;
  children: ReactNode;
  tone?: "info" | "warning" | "error";
  actions?: ReactNode;
}) {
  const Icon = tone === "error" ? CircleAlert : tone === "warning" ? TriangleAlert : Info;
  return (
    <aside className={styles.notice} data-tone={tone} role={tone === "error" ? "alert" : "note"} aria-label={title}>
      <span className={styles.icon}><Icon size={18} aria-hidden="true" /></span>
      <div className={styles.content}>
        <p className={styles.title}>{title}</p>
        <div className={styles.description}>{children}</div>
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </aside>
  );
}
