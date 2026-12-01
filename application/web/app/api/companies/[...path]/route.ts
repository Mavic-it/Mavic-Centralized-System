import { NextRequest } from "next/server";
import { forwardApiResponse } from "../../proxy-response";

const UPSTREAM_TIMEOUT_MS = 10_000;
const GET_RETRY_DELAY_MS = 150;

async function proxy(request: NextRequest): Promise<Response> {
  const configuredApiUrl = process.env.AUTH_API_URL ?? "http://localhost:4000";
  let target: URL;
  try {
    target = new URL(`/companies${request.nextUrl.pathname.replace(/^\/api\/companies/, "")}`, configuredApiUrl);
    target.search = request.nextUrl.search;
    if (!["http:", "https:"].includes(target.protocol)) throw new Error();
  } catch {
    return Response.json({ message: "Company service is unavailable." }, { status: 503 });
  }
  try {
    const body = request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.text();
    const maxAttempts = request.method === "GET" ? 2 : 1;
    let upstream: Response | undefined;
    let lastError: unknown;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        upstream = await fetch(target, {
          method: request.method,
          headers: {
            ...(request.headers.get("content-type") ? { "Content-Type": request.headers.get("content-type")! } : {}),
            ...(request.headers.get("cookie") ? { Cookie: request.headers.get("cookie")! } : {}),
          },
          ...(body === undefined ? {} : { body }),
          cache: "no-store",
          signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        });
        break;
      } catch (error) {
        lastError = error;
        if (attempt + 1 < maxAttempts && !request.signal.aborted) {
          await new Promise(resolve => setTimeout(resolve, GET_RETRY_DELAY_MS));
        }
      }
    }
    if (!upstream) throw lastError ?? new Error("Company service is unavailable.");
    return forwardApiResponse(upstream);
  } catch {
    return Response.json({ message: "Company service is temporarily unavailable." }, { status: 503 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
