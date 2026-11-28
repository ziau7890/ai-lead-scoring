export type LeadScoringErrorCode =
  | "MODEL_REFUSED"
  | "MODEL_OUTPUT_TRUNCATED"
  | "MODEL_OUTPUT_INVALID"
  | "UPSTREAM_RATE_LIMITED"
  | "UPSTREAM_UNAVAILABLE"
  | "UPSTREAM_TIMEOUT"
  | "CONFIGURATION_ERROR";

/** Errors from the scoring service, with a safe public message and HTTP status. */
export class LeadScoringError extends Error {
  constructor(
    public readonly code: LeadScoringErrorCode,
    public readonly status: number,
    public readonly publicMessage: string,
    options?: { cause?: unknown },
  ) {
    super(`${code}: ${publicMessage}`, options);
    this.name = "LeadScoringError";
  }
}
