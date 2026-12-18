/** Bounded diagnostic projection only. Never reads headers, messages, keys or bodies. */
export function sdkHeadDiagnostics(value: unknown, failed: boolean): {
  sdkResult: string; httpStatusCode?: number; sdkAttempts?: number;
  sdkTotalRetryDelayMs?: number; errorName?: string; errorCode?: string;
} {
  const out: ReturnType<typeof sdkHeadDiagnostics> = { sdkResult: failed ? 'ERROR' : 'PRESENT' };
  try {
    const v = value as { name?: unknown; Code?: unknown; code?: unknown; $metadata?: {
      httpStatusCode?: unknown; attempts?: unknown; totalRetryDelay?: unknown;
    }} | null;
    const m = v?.$metadata;
    if (Number.isInteger(m?.httpStatusCode) && Number(m!.httpStatusCode) >= 100 && Number(m!.httpStatusCode) <= 599)
      out.httpStatusCode = Number(m!.httpStatusCode);
    if (Number.isSafeInteger(m?.attempts) && Number(m!.attempts) >= 1) out.sdkAttempts = Number(m!.attempts);
    if (typeof m?.totalRetryDelay === 'number' && Number.isFinite(m.totalRetryDelay) && m.totalRetryDelay >= 0)
      out.sdkTotalRetryDelayMs = m.totalRetryDelay;
    if (failed) {
      const safe = (s: unknown): s is string => typeof s === 'string' && /^[A-Za-z][A-Za-z0-9_]{0,63}$/.test(s);
      if (safe(v?.name)) out.errorName = v!.name;
      const code = v?.Code ?? v?.code;
      if (safe(code)) out.errorCode = code;
      if (out.httpStatusCode === 404) out.sdkResult = 'ABSENT_HTTP404';
      else if (v?.name === 'NotFound' || v?.name === 'NoSuchKey' || v?.Code === 'NotFound' || v?.Code === 'NoSuchKey')
        out.sdkResult = 'ABSENT_CLASSIFIED_WITHOUT_ACCREDITED_HTTP404';
    }
  } catch { /* Hostile diagnostic getters must never alter a storage result. */ }
  return out;
}
