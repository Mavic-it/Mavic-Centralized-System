export type NotificationDestination = {
  title: string;
  message: string;
  href?: string | null;
};

export function notificationMessage(alert: NotificationDestination): string {
  const incident = alert.href?.split("?")[0] === "/incidents" ||
    /incident|private report update/i.test(alert.title);
  return incident
    ? alert.message.replace(/^INC-[A-Z0-9-]+\s*(?:[?·|:–—]\s*)?/i, "")
    : alert.message;
}

export function notificationDestination(alert: NotificationDestination, canReviewResets: boolean): string | null {
  let href = alert.href;
  if (!href && alert.title === "Password reset requested") href = "/system/password-reset-requests";
  if (!href || !href.startsWith("/") || href.startsWith("//") || /[\\\s]/.test(href)) return null;
  if (href.split("?")[0] === "/system/password-reset-requests" && !canReviewResets) return null;
  return href;
}
