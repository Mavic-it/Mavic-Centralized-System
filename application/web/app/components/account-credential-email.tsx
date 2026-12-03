"use client";
import { FormLayout } from "@/app/components/ui/form-layout";

import type { FormEvent } from "react";
import type { WorkspaceAccount } from "../data/people";
import { Modal } from "./ui/modal";
import styles from "./people-workspace.module.css";

export function AccountCredentialNotice() {
  return (
    <p className={styles.fieldHint}>
      A secure temporary password is generated automatically and emailed to the
      registered address in the background after the account is saved. Delivery
      status updates in User Access. The user must change it on first sign-in. If email
      delivery fails, use Regenerate & email from the account actions.
    </p>
  );
}

export function AccountCredentialStatus({
  account,
}: {
  account: WorkspaceAccount;
}) {
  if (
    !account.credentialEmailStatus ||
    account.credentialEmailStatus === "NOT_REQUIRED"
  )
    return null;
  const status = account.credentialEmailStatus;
  const text =
    status === "ACCEPTED_BY_PROVIDER"
      ? "Credential email accepted"
      : status === "FAILED"
        ? "Credential email failed"
        : status === "PROCESSING"
          ? "Credential email processing"
          : "Credential email pending";
  return (
    <div className={styles.fieldHint}>
      <span className={styles.cellSecondary}>{text}</span>
      {account.mustChangePassword && (
        <span className={styles.cellSecondary}>Password change required</span>
      )}
      {account.temporaryPasswordExpiresAt && account.mustChangePassword && (
        <span className={styles.cellSecondary}>
          Expires{" "}
          {new Date(account.temporaryPasswordExpiresAt).toLocaleString()}
        </span>
      )}
    </div>
  );
}

export function CredentialRegenerationDialog({
  account,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  account: WorkspaceAccount;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <Modal
      className={`${styles.modal} ${styles.userAccessDialog} ${styles.credentialDialog}`}
      aria-labelledby="credential-email-title"
      aria-describedby="credential-email-description"
      onClose={onClose}
      busy={pending}
    >
      <div data-drawer-header="" className={styles.modalHeader}>
        <h2 id="credential-email-title">Regenerate & email credentials</h2>
      <button type="button" className="app-modal-close" aria-label="Close drawer" onClick={onClose} disabled={pending}><span aria-hidden="true">×</span></button></div>
      <FormLayout
        onSubmit={onSubmit}
        className={styles.userAccessForm}
        frame="flush"
      >
        <div className={styles.userAccessBody}>
          <p
            className={styles.userAccessIntro}
            id="credential-email-description"
          >
            Generate a new temporary password for{" "}
            <strong>{account.name}</strong> and email it to{" "}
            <strong>{account.email}</strong>.
          </p>
          <div className={styles.credentialImpact} role="note">
            <strong>What happens next</strong>
            <p>
              The previous temporary password will stop working and existing
              sessions will be signed out.
            </p>
            <p>The user must change the new password on first sign-in.</p>
          </div>
          <p className={styles.credentialDeliveryNote}>
            Provider acceptance does not confirm inbox delivery. Allow 30
            seconds between attempts; an interrupted send can be retried after
            two minutes.
          </p>
          {error && (
            <p className={styles.formError} role="alert">
              {error}
            </p>
          )}
        </div>
        <footer className={styles.userAccessActions}>
          <button
            className={styles.secondaryButton}
            disabled={pending}
            onClick={onClose}
            type="button"
          >
            Cancel
          </button>
          <button
            className={styles.primaryButton}
            disabled={pending}
            type="submit"
          >
            {pending ? "Sending credential email…" : "Regenerate & email"}
          </button>
        </footer>
      </FormLayout>
    </Modal>
  );
}
