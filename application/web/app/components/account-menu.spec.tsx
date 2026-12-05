import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AccountMenu, accountPhoto } from "./account-menu";

vi.mock("next/navigation", () => ({ usePathname: () => "/inventory" }));

describe("Top bar account menu", () => {
  it("uses the correct authenticated picture source with an encoded version", () => {
    expect(accountPhoto(null)).toBeNull();
    expect(accountPhoto({ name: "Alex", employeeId: "employee-1", profilePictureUpdatedAt: "v&1" })).toBe("/api/employees/employee-1/profile-picture?v=v%261");
    expect(accountPhoto({ name: "Alex", employeeId: null, profilePictureUpdatedAt: "v1" })).toBe("/api/users/me/profile-picture?v=v1");
  });
  it("offers personal profile navigation and sign out without losing the fallback control", () => {
    const html = renderToStaticMarkup(<AccountMenu role="EMPLOYEE" onSignOut={vi.fn()} />);
    expect(html).toContain('href="/me"');
    expect(html).toContain("My profile");
    expect(html).toContain("Sign out");
    expect(html).toContain('popover="auto"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Your account");
    expect(renderToStaticMarkup(<AccountMenu role="SUPER_ADMIN" onSignOut={vi.fn()} />)).toContain('href="/my-profile"');
  });
});
