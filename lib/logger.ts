/**
 * Minimal structured JSON logger. One line per event so log platforms can index fields.
 *
 * Rule: never log lead contents (names, emails, messages) or secrets. Log ids, codes,
 * counts and timings only.
 */
type Level = "debug" | "info" | "warn" | "error";
type Fields = Record<string, string | number | boolean | null | undefined>;

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return { errorName: error.name, errorMessage: error.message.slice(0, 500) };
  }
  return { errorName: "NonError", errorMessage: String(error).slice(0, 500) };
}

function write(level: Level, msg: string, fields?: Fields, error?: unknown) {
  if (process.env.NODE_ENV === "test" && !process.env.LOG_IN_TESTS) return;
  const line = JSON.stringify({
    time: new Date().toISOString(),
    level,
    msg,
    ...fields,
    ...(error !== undefined ? serializeError(error) : {}),
  });
  if (level === "error" || level === "warn") console.error(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, fields?: Fields) => write("debug", msg, fields),
  info: (msg: string, fields?: Fields) => write("info", msg, fields),
  warn: (msg: string, fields?: Fields, error?: unknown) => write("warn", msg, fields, error),
  error: (msg: string, fields?: Fields, error?: unknown) => write("error", msg, fields, error),
};

export const REQUEST_ID_HEADER = "x-request-id";

export function requestIdFrom(headers: Headers): string {
  const incoming = headers.get(REQUEST_ID_HEADER);
  return incoming && /^[A-Za-z0-9_-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
}
