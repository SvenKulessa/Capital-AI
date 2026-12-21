type RefreshResult = {
  status: 'connected' | 'reconnect_required' | 'retry_later' | 'not_refreshed' | 'unavailable' | 'paid_read_not_approved';
  expiresAt: string | null;
};

export function classifyXRefreshResponse(httpStatus: number, body: unknown): RefreshResult {
  const value = typeof body === 'object' && body !== null ? body as Record<string, unknown> : {};
  if (httpStatus === 200 && value.status === 'connected') {
    return { status: 'connected', expiresAt: typeof value.expiresAt === 'string' ? value.expiresAt : null };
  }
  if (httpStatus === 403 && value.error === 'social_x_paid_read_not_approved') {
    return { status: 'paid_read_not_approved', expiresAt: null };
  }
  if (httpStatus === 429 && value.status === 'retry_later') return { status: 'retry_later', expiresAt: null };
  if ((httpStatus === 409 || httpStatus === 503) && value.status === 'reconnect_required') {
    return { status: 'reconnect_required', expiresAt: null };
  }
  if (httpStatus === 503 && value.status === 'not_refreshed') return { status: 'not_refreshed', expiresAt: null };
  return { status: 'unavailable', expiresAt: null };
}
