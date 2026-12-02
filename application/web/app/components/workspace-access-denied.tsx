import { ShieldAlert } from "lucide-react";
import styles from "./workspace-access-error.module.css";

export function WorkspaceAccessDenied() {
  return (
    <section className={styles.surface} aria-labelledby="workspace-denied-title">
      <div className={styles.card}>
        <span className={styles.icon}>
          <ShieldAlert size={28} aria-hidden="true" />
        </span>
        <div role="alert">
          <p className={styles.eyebrow}>ACCESS RESTRICTED</p>
          <h1 id="workspace-denied-title">You don&apos;t have access to this page</h1>
          <p className={styles.description}>
            Your account doesn&apos;t currently have permission to view this page. Contact your
            administrator if you believe this is a mistake.
          </p>
        </div>
        <div className={styles.footer}>
          <ShieldAlert size={15} aria-hidden="true" />
          <span>Secure workspace access</span>
        </div>
      </div>
    </section>
  );
}
