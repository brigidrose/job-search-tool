// Small helpers shared by the route handlers.

export function errorJson(message: string, status: number) {
  return Response.json({ error: message }, { status });
}

/** Parses a JSON object body, or returns null. */
export async function readBody(request: Request): Promise<Record<string, unknown> | null> {
  const body = await request.json().catch(() => null);
  return body && typeof body === "object" && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : null;
}

export class InputError extends Error {}

/**
 * Optional text field: trimmed, empty becomes null, too long is an error.
 * `undefined` (field absent) passes through so PATCH can tell "unset" apart.
 */
export function text(body: Record<string, unknown>, field: string, max = 300) {
  const value = body[field];
  if (value === undefined) return undefined;
  if (value === null) return null;
  if (typeof value !== "string") throw new InputError(`${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new InputError(`${field} is too long`);
  return trimmed === "" ? null : trimmed;
}

export function requiredText(body: Record<string, unknown>, field: string, max = 300) {
  const value = text(body, field, max);
  if (!value) throw new InputError(`${field} is required`);
  return value;
}

export function url(body: Record<string, unknown>, field: string) {
  const value = text(body, field, 1000);
  if (value && !/^https?:\/\//i.test(value)) {
    throw new InputError(`${field} must start with http:// or https://`);
  }
  return value;
}

export function email(body: Record<string, unknown>, field: string) {
  const value = text(body, field, 254);
  if (value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new InputError(`${field} looks invalid`);
  }
  return value;
}

/** Runs a handler body, turning InputError into a 400. */
export async function handle(fn: () => Promise<Response>) {
  try {
    return await fn();
  } catch (err) {
    if (err instanceof InputError) return errorJson(err.message, 400);
    throw err;
  }
}
