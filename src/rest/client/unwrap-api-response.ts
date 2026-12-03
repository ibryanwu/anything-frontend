/**
 * Unwrap Nest ApiResponseInterceptor envelopes for frontend consumers.
 *
 * Wrapped success: { code: 0, data: T, msg?, warnings? }
 * Exceptions (pass through): login { user, token }, utils { success }, blobs, non-envelope JSON.
 *
 * When `warnings` is present (appointment create/patch etc.), return CareMutationResult shape
 * `{ data, warnings }` so existing callers keep working.
 */
export type ApiResponseEnvelope<T = unknown> = {
  code: number;
  data: T;
  msg?: string;
  message?: string;
  warnings?: unknown[];
};

export class ApiResponseError extends Error {
  code: number;
  payload: unknown;

  constructor(code: number, message: string, payload: unknown) {
    super(message);
    this.name = 'ApiResponseError';
    this.code = code;
    this.payload = payload;
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

export function unwrapApiResponseBody<T = unknown>(body: unknown): T {
  if (body == null || typeof body !== 'object') {
    return body as T;
  }

  // Binary / special types — never envelopes
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return body as T;
  }
  if (body instanceof ArrayBuffer) {
    return body as T;
  }

  if (!isPlainObject(body) || typeof body.code !== 'number') {
    return body as T;
  }

  const envelope = body as ApiResponseEnvelope;

  if (envelope.code !== 0) {
    throw new ApiResponseError(
      envelope.code,
      String(envelope.msg ?? envelope.message ?? 'Request failed'),
      body
    );
  }

  // Soft-warning writes (appointments): keep CareMutationResult `{ data, warnings }`.
  // Batch preview aggregates use top-level warnings too — merge onto the preview object.
  if ('warnings' in envelope) {
    const payload = envelope.data;
    if (isPlainObject(payload) && Array.isArray(payload.conflicts)) {
      return {
        ...payload,
        warnings: envelope.warnings ?? []
      } as T;
    }
    return {
      data: payload,
      warnings: envelope.warnings ?? []
    } as T;
  }

  return envelope.data as T;
}
