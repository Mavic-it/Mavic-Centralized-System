"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import type { WorkspaceRole } from "../data/people";
import styles from "./account-menu.module.css";

export type AccountIdentity = {
  name: string;
  employeeId: string | null;
  profilePictureUpdatedAt: string | null;
};

export function accountPhoto(identity: AccountIdentity | null) {
  if (!identity?.profilePictureUpdatedAt) return null;
  const path = identity.employeeId
    ? `/api/employees/${encodeURIComponent(identity.employeeId)}/profile-picture`
    : "/api/users/me/profile-picture";
  return `${path}?v=${encodeURIComponent(identity.profilePictureUpdatedAt)}`;
}

export function AccountMenu({ role, onSignOut, disabled = false }: {
  role: WorkspaceRole; onSignOut: () => void; disabled?: boolean;
}) {
  const id = useId();
  const pathname = usePathname();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const profile = useRef<HTMLAnchorElement>(null);
  const [identity, setIdentity] = useState<AccountIdentity | null>(null);
  const [open, setOpen] = useState(false);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const refresh = async () => {
      try {
        const response = await fetch("/api/users/me/identity", {
          cache: "no-store", credentials: "same-origin", signal: controller.signal,
        });
        if (!response.ok) return;
        const data: AccountIdentity = await response.json();
        if (!controller.signal.aborted && typeof data.name === "string") setIdentity(data);
      } catch { /* Keep the account controls usable during a network failure. */ }
    };
    void refresh();
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener("focus", refresh);
    return () => { controller.abort(); window.clearInterval(timer); window.removeEventListener("focus", refresh); };
  }, [pathname]);
  const name = identity?.name.trim() || "Your account";
  const photo = accountPhoto(identity);
  const close = () => panel.current?.hidePopover();
  const roleLabel = role.toLowerCase().replaceAll("_", " ");
  const avatar = <span className={styles.avatar} aria-hidden="true">
    {photo && failedPhoto !== photo ? <Image src={photo} alt="" width={32} height={32} unoptimized onError={() => setFailedPhoto(photo)} />
      : identity?.name.trim() ? name.split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() : <UserRound size={18} />}
  </span>;
  return <>
    <button ref={trigger} type="button" className={styles.trigger}
      aria-label={`Account: ${name}`} aria-haspopup="dialog" aria-expanded={open}
      aria-controls={id} disabled={disabled} title={name}
      onClick={() => {
        if (open) { close(); return; }
        if (!panel.current || !trigger.current) return;
        panel.current.style.top = `${trigger.current.getBoundingClientRect().bottom + 8}px`;
        panel.current.showPopover();
        profile.current?.focus();
      }}>
      <ChevronDown className={styles.chevron} size={14} aria-hidden="true" />
      <span className={styles.accountText}><span className={styles.name}>{name}</span><span className={styles.caption}>{roleLabel}</span></span>
      {avatar}
    </button>
    <div ref={panel} id={id} popover="auto" role="dialog" aria-label="Account options" className={styles.panel}
      onToggle={event => setOpen(event.newState === "open")}
      onKeyDown={event => { if (event.key === "Escape") { event.preventDefault(); close(); trigger.current?.focus(); } }}>
      <div className={styles.identity}>{avatar}<div className={styles.identityText}><strong>{name}</strong><span>{roleLabel}</span></div></div>
      <Link ref={profile} href={role === "SUPER_ADMIN" ? "/my-profile" : "/me"} onClick={close}><span className={styles.itemIcon}><UserRound size={17} aria-hidden="true" /></span>My profile</Link>
      <button type="button" className={styles.signOut} disabled={disabled} onClick={() => { close(); trigger.current?.focus(); onSignOut(); }}><span className={styles.itemIcon}><LogOut size={17} aria-hidden="true" /></span>Sign out</button>
    </div>
  </>;
}
