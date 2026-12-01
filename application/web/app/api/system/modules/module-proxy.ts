import type { NextRequest } from "next/server";
import { forwardApiResponse } from "../../proxy-response";

export async function proxySystemModules(request: NextRequest): Promise<Response> {
  try {
    const target = new URL(`/system/modules${request.nextUrl.pathname.replace(/^\/api\/system\/modules/, "")}`,
      process.env.AUTH_API_URL ?? "http://localhost:4000");
    if (!["http:", "https:"].includes(target.protocol)) throw new Error();
    target.search = request.nextUrl.search;
    const origin = request.headers.get("origin");
    if (request.method !== "GET" && origin && origin !== request.nextUrl.origin)
      return Response.json({ message: "Module changes must come from this workspace." }, { status: 403 });
    const body = request.method === "GET" ? undefined : await request.text();
    if (body && body.length > 131072) return Response.json({ message: "Request is too large." }, { status: 413 });
    const upstream = await fetch(target, { method: request.method,
      headers: { ...(request.headers.get("cookie") ? { Cookie: request.headers.get("cookie")! } : {}),
        ...(body ? { "Content-Type": "application/json" } : {}) }, body, cache: "no-store", signal: AbortSignal.timeout(10000) });
    return forwardApiResponse(upstream);
  } catch {
    return Response.json({ message: "System modules are temporarily unavailable." }, { status: 503 });
  }
}
