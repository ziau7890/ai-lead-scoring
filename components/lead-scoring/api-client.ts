import type {
  ApiErrorBody,
  LeadScoreListResponse,
  ScoreLeadResponse,
  StoredLeadScore,
} from "@/lib/lead-scoring/types";
import type { LeadInput, Priority } from "@/lib/lead-scoring/schema";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields?: Record<string, string[] | undefined>,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(input, { ...init, headers: { accept: "application/json", ...init?.headers } });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Could not reach the server. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => null)) as unknown;
  if (!res.ok) {
    const err = (body as ApiErrorBody | null)?.error;
    throw new ApiError(res.status, err?.code ?? "HTTP_ERROR", err?.message ?? `Request failed (${res.status}).`, err?.fields);
  }
  return body as T;
}

export function scoreLeadRequest(lead: LeadInput, signal?: AbortSignal) {
  return request<ScoreLeadResponse>("/api/lead-score", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(lead),
    signal,
  });
}

export function listLeadScoresRequest(params: { cursor?: string | null; priority?: Priority | "all"; limit?: number }) {
  const qs = new URLSearchParams();
  qs.set("limit", String(params.limit ?? 20));
  if (params.cursor) qs.set("cursor", params.cursor);
  if (params.priority && params.priority !== "all") qs.set("priority", params.priority);
  return request<LeadScoreListResponse>(`/api/lead-scores?${qs}`);
}

export function getLeadScoreRequest(id: string) {
  return request<StoredLeadScore>(`/api/lead-scores/${encodeURIComponent(id)}`);
}
