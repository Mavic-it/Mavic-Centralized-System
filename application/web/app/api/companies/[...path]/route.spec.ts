import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET, PATCH } from "./route";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("company API proxy", () => {
  it("forwards the session cookie and query string", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const fetcher = vi.fn().mockResolvedValue(Response.json({ success: true }));
    vi.stubGlobal("fetch", fetcher);

    const response = await GET(new NextRequest(
      "http://localhost:3000/api/companies/company-1/modules?branchId=branch-1",
      { headers: { cookie: "mspaces_session=fixture" } },
    ));

    expect(response.status).toBe(200);
    expect(String(fetcher.mock.calls[0][0])).toBe(
      "http://localhost:4000/companies/company-1/modules?branchId=branch-1",
    );
    expect(fetcher.mock.calls[0][1].headers.Cookie).toBe("mspaces_session=fixture");
  });

  it("retries a transient GET connection failure once", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const fetcher = vi.fn()
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(Response.json({ success: true }));
    vi.stubGlobal("fetch", fetcher);

    const response = await GET(new NextRequest(
      "http://localhost:3000/api/companies/company-1/modules",
    ));

    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(200);
  });

  it("does not retry mutations after a connection failure", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const fetcher = vi.fn().mockRejectedValue(new Error("connection reset"));
    vi.stubGlobal("fetch", fetcher);

    const response = await PATCH(new NextRequest(
      "http://localhost:3000/api/companies/company-1/modules/hr.employees",
      { method: "PATCH", body: JSON.stringify({ state: "ENABLED" }) },
    ));

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(503);
  });

  it("preserves unauthorized responses without retrying", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const fetcher = vi.fn().mockResolvedValue(
      Response.json({ message: "Authentication required" }, { status: 401 }),
    );
    vi.stubGlobal("fetch", fetcher);

    const response = await GET(new NextRequest(
      "http://localhost:3000/api/companies/company-1/modules",
    ));

    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(response.status).toBe(401);
  });
});
