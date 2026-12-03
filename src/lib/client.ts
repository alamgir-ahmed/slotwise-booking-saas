"use client";

export type ApiError = { code: string; message: string; fields?: Record<string, string> };
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; error: ApiError };

/** Small fetch wrapper for the app's own JSON API. Never throws. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<ApiResult<T>> {
  try {
    const res = await fetch(path, {
      method: init.method ?? "GET",
      headers: init.body !== undefined ? { "content-type": "application/json" } : undefined,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: init.signal,
      cache: "no-store",
    });
    const json = await res.json().catch(() => ({}));
    if (res.ok) return { ok: true, data: json as T };
    return {
      ok: false,
      status: res.status,
      error: (json as { error?: ApiError }).error ?? { code: "http_error", message: `Request failed (${res.status}).` },
    };
  } catch (err) {
    if ((err as Error).name === "AbortError") return { ok: false, status: 0, error: { code: "aborted", message: "" } };
    return { ok: false, status: 0, error: { code: "network", message: "Can't reach the server. Check your connection and try again." } };
  }
}
