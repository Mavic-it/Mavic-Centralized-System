import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";

describe("notifications same-origin proxy", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("forwards the session cookie, pagination, and filter", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const upstreamFetch = vi.fn().mockResolvedValue(
      Response.json({ items: [], total: 0, unreadCount: 0, page: 1, pageSize: 30 }),
    );
    vi.stubGlobal("fetch", upstreamFetch);

    const response = await GET(
      new NextRequest(
        "http://localhost:3000/api/notifications/inbox?page=1&filter=all",
        { headers: { cookie: "mspaces_session=fixture" } },
      ),
    );

    expect(response.status).toBe(200);
    expect(String(upstreamFetch.mock.calls[0][0])).toBe(
      "http://localhost:4000/notifications/inbox?page=1&filter=all",
    );
    expect(upstreamFetch.mock.calls[0][1].headers.Cookie).toBe(
      "mspaces_session=fixture",
    );
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("retries a transient network failure before returning 503", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    const upstreamFetch = vi
      .fn()
      .mockRejectedValueOnce(new Error("connection reset"))
      .mockResolvedValueOnce(
        Response.json({ items: [], total: 0, unreadCount: 0, page: 1, pageSize: 30 }),
      );
    vi.stubGlobal("fetch", upstreamFetch);

    const response = await GET(
      new NextRequest("http://localhost:3000/api/notifications/inbox"),
    );

    expect(upstreamFetch).toHaveBeenCalledTimes(2);
    expect(response.status).toBe(200);
  });

  it("returns a private 503 after both upstream attempts fail", async () => {
    vi.stubEnv("AUTH_API_URL", "http://localhost:4000");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("offline")),
    );

    const response = await GET(
      new NextRequest("http://localhost:3000/api/notifications/inbox"),
    );

    expect(response.status).toBe(503);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });
});
