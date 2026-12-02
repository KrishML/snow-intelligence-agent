import type { z } from "zod";
import { useUi } from "../store";
import { sessionInfoSchema } from "./schemas";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfterSeconds: number | null = null,
    public requestId: string | null = null,
  ) {
    super(message);
  }
}

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const { csrfToken } = useUi.getState();
  const method = (init.method ?? "GET").toUpperCase();
  const requestId = crypto.randomUUID().replaceAll("-", "");
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: {
        "X-Request-ID": requestId,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(csrfToken && method !== "GET" && method !== "HEAD" ? { "X-CSRF-Token": csrfToken } : {}),
        ...init.headers,
      },
    });
  } catch {
    throw new ApiError(0, "Network error. Check your connection and try again.");
  }
  if (response.status === 401) {
    useUi.getState().setSignedOut();
  }
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") detail = body.detail;
      else if (Array.isArray(body.detail)) detail = body.detail.map((d: { msg: string }) => d.msg).join("; ");
    } catch {
      // keep statusText
    }
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get("Retry-After"));
      const seconds = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : null;
      throw new ApiError(
        429,
        seconds ? `Too many requests. Try again in ${seconds} seconds.` : "Too many requests. Try again shortly.",
        seconds,
      );
    }
    // Quote the ID on server errors so a report can be matched to the backend logs.
    const id = response.headers.get("X-Request-ID") ?? requestId;
    throw new ApiError(
      response.status,
      response.status >= 500 ? `${detail} (ref ${id.slice(0, 8)})` : detail,
      null,
      id,
    );
  }
  return response;
}

/** A response that parsed as JSON but does not match what the UI expects. */
export class ResponseShapeError extends ApiError {}

/** Fetch JSON and validate it against ``schema`` so a backend change shows an error panel, not a crash. */
export async function apiJson<S extends z.ZodType>(
  path: string,
  schema: S,
  init?: RequestInit,
): Promise<z.infer<S>> {
  const response = await apiFetch(path, init);
  const parsed = schema.safeParse(await response.json().catch(() => undefined));
  if (!parsed.success) {
    const id = response.headers.get("X-Request-ID");
    console.error(`Unexpected response from ${path}`, parsed.error.issues);
    throw new ResponseShapeError(
      502,
      `The server sent an unexpected response${id ? ` (ref ${id.slice(0, 8)})` : ""}.`,
      null,
      id,
    );
  }
  return parsed.data;
}

/** Restore a session from the cookie; resolves the auth state either way. */
export async function restoreSession(): Promise<void> {
  try {
    const session = await apiJson("/api/auth/me", sessionInfoSchema);
    useUi.getState().setSignedIn(session.csrf_token, session.is_admin);
  } catch {
    useUi.getState().setSignedOut();
  }
}

export async function login(password: string): Promise<void> {
  const session = await apiJson("/api/auth/login", sessionInfoSchema, {
    method: "POST",
    body: JSON.stringify({ password }),
  });
  useUi.getState().setSignedIn(session.csrf_token, session.is_admin);
}

export async function logout(): Promise<void> {
  await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
  useUi.getState().setSignedOut();
}
