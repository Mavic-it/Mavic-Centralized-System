import { NextRequest } from "next/server";
import { forwardApiResponse } from "../../proxy-response";

async function proxy(request: NextRequest): Promise<Response> {
  const apiUrl = process.env.AUTH_API_URL ?? "http://localhost:4000";
  try {
    const target = new URL(
      `/notifications${request.nextUrl.pathname.replace(/^\/api\/notifications/, "")}`,
      apiUrl,
    );
    if (!["http:", "https:"].includes(target.protocol))
      throw new Error("Unsupported API protocol");
    target.search = request.nextUrl.search;

    let upstream: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        upstream = await fetch(target, {
          method: request.method,
          headers: {
            ...(request.headers.get("cookie")
              ? { Cookie: request.headers.get("cookie")! }
              : {}),
            ...(request.headers.get("content-type")
              ? { "Content-Type": request.headers.get("content-type")! }
              : {}),
          },
          cache: "no-store",
          signal: AbortSignal.timeout(10_000),
        });
        break;
      } catch (cause) {
        lastError = cause;
      }
    }
    if (!upstream) throw lastError ?? new Error("Notification API unavailable");

    const response = forwardApiResponse(upstream);
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  } catch {
    return Response.json({
      message: "Notification service is temporarily unavailable.",
    }, {
      status: 503,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }
}

export const GET = proxy;
export const POST = proxy;

export const DELETE = proxy;
