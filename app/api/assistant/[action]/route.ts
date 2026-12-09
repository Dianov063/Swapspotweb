import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

const sessionName = "swapspot_assistant_session";
const cookiePath = "/api/assistant";
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const claimKey = /^[A-Za-z0-9_-]{43}$/;
const tokenPattern = /^[A-Za-z0-9_-]{24,256}$/;
const pilotAccountPattern = /^swapspot-mcp-[a-f0-9]{24}@example\.test$/;

function pilotEmail(key: string) {
  return `swapspot-mcp-${createHash("sha256").update(key).digest("hex").slice(0, 24)}@example.test`;
}

function respond(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
}

const authPaths = {
  register: "register",
  login: "login",
  verify: "verify-email",
  resend: "resend-verification",
  reset: "request-password-reset",
} as const;

/** The browser uses the regular SwapSpot account endpoints through a first-party HttpOnly session. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ action: string }> }) {
  const origin = process.env.SWAPSPOT_ASSISTANT_WEB_ORIGIN
    || (process.env.NODE_ENV === "development" ? new URL(request.url).origin : "https://www.swapspot.org");
  if (request.headers.get("origin") !== origin || !request.headers.get("content-type")?.startsWith("application/json")) {
    return respond({ error: "untrusted_origin" }, 403);
  }
  const base = (process.env.APP_PLATFORM_URL || "").replace(/\/+$/, "");
  const slug = process.env.APP_PLATFORM_APP_SLUG || "swapspot";
  const pilot = process.env.SWAPSPOT_ASSISTANT_PILOT_REGISTRATION === "true";
  if (!base || !["swapspot", "swapspot_staging"].includes(slug) || (pilot && slug !== "swapspot_staging")) {
    return respond({ error: "unavailable" }, 503);
  }

  const { action } = await params;
  const maxRequestBytes = 48 * 1024;
  const reader = request.body?.getReader();
  if (!reader) return respond({ error: "invalid_form" }, 400);
  const decoder = new TextDecoder();
  let size = 0;
  let raw = "";
  let body: Record<string, unknown>;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > maxRequestBytes) {
        await reader.cancel();
        return respond({ error: "invalid_form" }, 413);
      }
      raw += decoder.decode(value, { stream: true });
    }
    const data = JSON.parse(raw + decoder.decode());
    if (!data || typeof data !== "object" || Array.isArray(data)) return respond({ error: "invalid_form" }, 400);
    body = data;
  } catch {
    return respond({ error: "invalid_form" }, 400);
  }

  const stored = request.cookies.get(sessionName)?.value;
  const token = stored && tokenPattern.test(stored) ? stored : undefined;
  const headers = new Headers({ "Content-Type": "application/json", "X-App-Slug": slug });
  const root = `/v1/apps/${slug}/swapspot/assistant/drafts`;
  const locale = body.locale === "ru" ? "ru" : "en";
  let path: string;
  let payload: unknown = body;
  let method = "POST";

  if (Object.hasOwn(authPaths, action)) {
    if (typeof body.claim_key !== "string" || !claimKey.test(body.claim_key)) return respond({ error: "invalid_link" }, 400);
    if (pilot) {
      // Only the account derived from this claim can receive a pilot verification code.
      const allowed = action === "login"
        ? typeof body.email === "string" && pilotAccountPattern.test(body.email)
        : action !== "reset" && body.email === pilotEmail(body.claim_key);
      if (!allowed) return respond({ error: "pilot_account_required" }, 403);
    }
    // All authentication starts with a valid first-party handoff.
    try {
      const checked = await fetch(base + root + "/preview", {
        method: "POST", headers, body: JSON.stringify({ claim_key: body.claim_key }),
        cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000),
      });
      if (!checked.ok) return respond({ error: checked.status === 404 ? "draft_link_not_found" : "unavailable" }, checked.status);
    } catch {
      return respond({ error: "unavailable" }, 503);
    }
    path = "/v1/auth/" + authPaths[action as keyof typeof authPaths];
    payload = {
      app_slug: slug,
      email: body.email,
      locale,
      ...(action === "register" || action === "login" ? { password: body.password } : {}),
      ...(action === "register" ? { profile: { full_name: body.name } } : {}),
      ...(action === "verify" ? { code: body.code } : {}),
    };
  } else if (action === "preview" || action === "claim") {
    if (typeof body.claim_key !== "string" || !claimKey.test(body.claim_key)) return respond({ error: "invalid_link" }, 400);
    path = `${root}/${action}`;
    payload = { claim_key: body.claim_key };
  } else if (action === "session") {
    path = `/v1/apps/${slug}/me`;
    method = "GET";
  } else if (action === "logout") {
    path = "/v1/auth/logout";
    payload = {};
  } else if (action === "review" || action === "publish") {
    if (typeof body.draft_id !== "string" || !uuid.test(body.draft_id)) return respond({ error: "invalid_link" }, 400);
    path = `${root}/${body.draft_id}`;
    method = action === "review" ? "GET" : "POST";
    if (action === "publish") {
      path += `/publish?locale=${locale}`;
      payload = { revision: body.revision, draft: body.draft, confirmed: body.confirmed };
    }
  } else {
    return respond({ error: "invalid_action" }, 404);
  }

  const authenticated = ["claim", "session", "logout", "review", "publish"].includes(action);
  if (authenticated && !token) return respond({ error: "sign_in_required" }, 401);
  if (authenticated) headers.set("Authorization", `Bearer ${token}`);

  let upstream: Response;
  try {
    upstream = await fetch(base + path, {
      method, headers, body: method === "POST" ? JSON.stringify(payload) : undefined,
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
    });
  } catch {
    return respond({ error: "unavailable" }, 503);
  }
  const data = upstream.status === 204 ? {} : await upstream.json().catch(() => ({}));
  if (!upstream.ok && !(action === "logout" && upstream.status === 401)) {
    const detail = typeof data.detail === "string" ? data.detail : "";
    const feedback = /^[a-z_]{1,80}$/.test(detail) ? detail
      : detail === "email is not verified" ? "email_unverified"
      : upstream.status === 409 && action === "register" ? "account_exists"
      : upstream.status === 429 ? "try_later"
      : upstream.status >= 500 ? "unavailable" : "invalid_form";
    const response = respond({ error: feedback }, upstream.status);
    if (authenticated && upstream.status === 401) {
      response.cookies.set(sessionName, "", { path: cookiePath, maxAge: 0 });
    }
    return response;
  }

  if (action === "login" || action === "verify") {
    if (typeof data.access_token !== "string" || !tokenPattern.test(data.access_token)) {
      return respond({ error: "sign_in_required" }, 401);
    }
    const response = respond({ email: data.user?.email });
    response.cookies.set(sessionName, data.access_token, {
      httpOnly: true, secure: origin.startsWith("https://"), sameSite: "strict", path: cookiePath,
      maxAge: Math.min(data.expires_in_seconds || 3600, 3600),
    });
    return response;
  }
  if (action === "logout") {
    const response = respond({ ok: true });
    response.cookies.set(sessionName, "", { path: cookiePath, maxAge: 0 });
    return response;
  }
  if (action === "session") return respond({ email: data.email });
  if (action === "preview" && pilot && typeof body.claim_key === "string") {
    return respond({ name: data.name, pilot_email: pilotEmail(body.claim_key) });
  }
  if (action === "register" || action === "resend") {
    if (pilot) {
      if (typeof data.test_verification_code !== "string" || !/^[0-9]{6}$/.test(data.test_verification_code)) {
        return respond({ error: "pilot_code_unavailable" }, 503);
      }
      return respond({ ok: true, pilot_code: data.test_verification_code });
    }
    return respond({ ok: true });
  }
  if (action === "reset") return respond({ ok: true });
  if (action === "publish" && typeof data.profile_url === "string" && URL.canParse(data.profile_url)) {
    const path = new URL(data.profile_url).pathname;
    if (/^\/helpers\/[a-z0-9-]+$/.test(path)) revalidatePath(path);
  }
  return respond(data);
}
