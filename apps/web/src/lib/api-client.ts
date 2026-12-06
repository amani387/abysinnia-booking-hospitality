import type {
  AdminSummary,
  AdminVerificationDetail,
  AdminVerificationRow,
  BookingDetail,
  BookingResponse,
  BookingSummary,
  CancellationResponse,
  FloorPlanUpsertRequest,
  LockResponse,
  LoginResponse,
  MeResponse,
  MerchantApplyRequest,
  MerchantBookingRow,
  MerchantDocument,
  MerchantDocumentUpload,
  MerchantDashboard,
  MerchantPropertyDetail,
  MerchantPropertyInput,
  MerchantPropertySummary,
  MerchantVerificationResponse,
  PaymentInitiateResponse,
  PropertyDetail,
  PropertySummary,
  RegisterRequest,
  RegisterResponse,
  TokenResponse,
  VerificationChallenge,
} from '@ethiopia-booking/api-types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Extra fields the API sent with the error, e.g. { code: 'ACCOUNT_LOCKED', lockedUntil }. */
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }

  get code(): string | undefined {
    return typeof this.details.code === 'string' ? this.details.code : undefined;
  }
}

let refreshing: Promise<string | null> | null = null;

/** Trade the stored refresh token for a new access token once; concurrent 401s share one attempt. */
function refreshAccessToken(): Promise<string | null> {
  const refreshToken = typeof window === 'undefined' ? null : tokenStore().getItem('refreshToken');
  if (!refreshToken) return Promise.resolve(null);
  refreshing ??= fetch(`${API_URL}/v1/auth/refresh`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
    cache: 'no-store',
  })
    .then(async (res) => {
      if (!res.ok) return null;
      const tokens = (await res.json()) as TokenResponse;
      if (!tokens.accessToken) return null;
      saveToken(tokens.accessToken);
      if (tokens.refreshToken) tokenStore().setItem('refreshToken', tokens.refreshToken);
      return tokens.accessToken;
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
  retried = false,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  // Live data (queues, availability, review status): never answer from the browser cache.
  const res = await fetch(`${API_URL}${path}`, { cache: 'no-store', ...options, headers });
  // Access tokens last an hour: renew once with the refresh token, then retry the same call.
  if (res.status === 401 && token && !retried) {
    const renewed = await refreshAccessToken();
    if (renewed) return request<T>(path, options, renewed, true);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    const { message, ...details } = body;
    throw new ApiError(res.status, typeof message === 'string' ? message : res.statusText, details);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  /** Signs in; stores the session unless an admin authenticator step comes next (mfaRequired). */
  login: async (
    email: string,
    password: string,
    opts: { portal?: 'guest' | 'merchant' | 'admin'; remember?: boolean } = {},
  ) => {
    const result = await request<LoginResponse>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, ...(opts.portal ? { portal: opts.portal } : {}) }),
    });
    if (result.accessToken) storeSession(result, opts.remember ?? true);
    return result;
  },

  verifyMfa: async (challengeId: string, code: string, remember = true) => {
    const tokens = await request<TokenResponse>('/v1/auth/mfa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeId, code }),
    });
    storeSession(tokens, remember);
    return tokens;
  },

  register: (body: RegisterRequest) =>
    request<RegisterResponse>('/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }),

  /** Confirms the email and signs the user in. */
  verifyEmail: async (email: string, code: string) => {
    const tokens = await request<TokenResponse>('/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email, code }),
    });
    storeSession(tokens, true);
    return tokens;
  },

  resendVerification: (email: string) =>
    request<VerificationChallenge>('/v1/auth/verify-email/resend', { method: 'POST', body: JSON.stringify({ email }) }),

  forgotPassword: (email: string, locale: string) =>
    request<{ message?: string }>('/v1/auth/password/forgot', {
      method: 'POST',
      body: JSON.stringify({ email, locale: locale === 'am' ? 'am' : 'en' }),
    }),

  resetPassword: (token: string, password: string) =>
    request<void>('/v1/auth/password/reset', { method: 'POST', body: JSON.stringify({ token, password }) }),

  searchProperties: (params: Record<string, string>) => {
    const qs = new URLSearchParams(params).toString();
    return request<PropertySummary[]>(`/v1/properties/search?${qs}`);
  },

  getProperty: (id: string, params?: { checkIn?: string; checkOut?: string }) => {
    const qs = params ? new URLSearchParams(params as Record<string, string>).toString() : '';
    return request<PropertyDetail>(`/v1/properties/${id}${qs ? `?${qs}` : ''}`);
  },

  createLock: (body: unknown, token: string) =>
    request<LockResponse>('/v1/bookings/lock', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  getLock: (lockId: string, token: string) =>
    request<LockResponse>(`/v1/bookings/locks/${lockId}`, {}, token),

  releaseLock: (lockId: string, token: string) =>
    request<void>(`/v1/bookings/locks/${lockId}`, { method: 'DELETE' }, token),

  initiatePayment: (body: unknown, token: string) =>
    request<PaymentInitiateResponse>('/v1/payments/initiate', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  mockConfirmPayment: (paymentId: string, token: string, outcome: 'success' | 'failed' = 'success') =>
    request<{ paymentId: string; status: string }>('/v1/payments/mock/confirm', {
      method: 'POST',
      body: JSON.stringify({ paymentId, outcome }),
    }, token),

  confirmBooking: (lockId: string, paymentId: string, token: string) =>
    request<BookingResponse>('/v1/bookings', {
      method: 'POST',
      body: JSON.stringify({ lockId, paymentId }),
    }, token),

  listBookings: (token: string, status?: 'upcoming' | 'past' | 'cancelled') => {
    const qs = status ? `?status=${status}` : '';
    return request<BookingSummary[]>(`/v1/bookings${qs}`, {}, token);
  },

  getBooking: (bookingId: string, token: string) =>
    request<BookingDetail>(`/v1/bookings/${bookingId}`, {}, token),

  cancelBooking: (bookingId: string, token: string) =>
    request<CancellationResponse>(`/v1/bookings/${bookingId}/cancel`, { method: 'POST' }, token),

  getMe: (token: string) => request<MeResponse>('/v1/auth/me', {}, token),

  applyMerchant: (body: MerchantApplyRequest, token: string) =>
    request<MerchantVerificationResponse>('/v1/merchant/apply', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  getMerchantVerification: (token: string) =>
    request<MerchantVerificationResponse>('/v1/merchant/verification', {}, token),

  getMerchantDashboard: (token: string) =>
    request<MerchantDashboard>('/v1/merchant/dashboard', {}, token),

  listMerchantProperties: (token: string, filter?: 'all' | 'live' | 'draft' | 'pending' | 'changes_requested') => {
    const qs = filter && filter !== 'all' ? `?filter=${filter}` : '';
    return request<MerchantPropertySummary[]>(`/v1/merchant/properties${qs}`, {}, token);
  },

  createMerchantProperty: (body: MerchantPropertyInput, token: string) =>
    request<MerchantPropertyDetail>('/v1/merchant/properties', {
      method: 'POST',
      body: JSON.stringify(body),
    }, token),

  getMerchantProperty: (propertyId: string, token: string) =>
    request<MerchantPropertyDetail>(`/v1/merchant/properties/${propertyId}`, {}, token),

  updateMerchantProperty: (propertyId: string, body: MerchantPropertyInput, token: string) =>
    request<MerchantPropertyDetail>(`/v1/merchant/properties/${propertyId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }, token),

  submitPropertyForReview: (propertyId: string, token: string) =>
    request<MerchantPropertyDetail>(`/v1/merchant/properties/${propertyId}/submit`, {
      method: 'POST',
    }, token),

  discardFloorPlanDraft: (propertyId: string, token: string) =>
    request<MerchantPropertyDetail>(`/v1/merchant/properties/${propertyId}/floor-plan/draft`, { method: 'DELETE' }, token),

  upsertFloorPlan: (propertyId: string, body: FloorPlanUpsertRequest, token: string) =>
    request<MerchantPropertyDetail>(`/v1/merchant/properties/${propertyId}/floor-plan`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }, token),

  listMerchantBookings: (
    token: string,
    params?: { status?: 'upcoming' | 'today' | 'past' | 'cancelled'; q?: string },
  ) => {
    const search = new URLSearchParams();
    if (params?.status) search.set('status', params.status);
    if (params?.q) search.set('q', params.q);
    const qs = search.toString();
    return request<MerchantBookingRow[]>(`/v1/merchant/bookings${qs ? `?${qs}` : ''}`, {}, token);
  },

  uploadMerchantDocument: (body: MerchantDocumentUpload, token: string) =>
    request<MerchantDocument>('/v1/merchant/documents', { method: 'POST', body: JSON.stringify(body) }, token),

  getAdminSummary: (token: string) => request<AdminSummary>('/v1/admin/summary', {}, token),

  listAdminVerifications: (token: string, status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending') =>
    request<AdminVerificationRow[]>(`/v1/admin/verifications?status=${status}`, {}, token),

  getAdminVerification: (verificationId: string, token: string) =>
    request<AdminVerificationDetail>(`/v1/admin/verifications/${verificationId}`, {}, token),

  approveVerification: (verificationId: string, token: string, note?: string) =>
    request<MerchantVerificationResponse>(
      `/v1/admin/verifications/${verificationId}/approve`,
      { method: 'POST', body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}) },
      token,
    ),

  rejectVerification: (
    verificationId: string,
    reason: string,
    token: string,
    flaggedDocuments: Array<'tradeLicense' | 'tinCertificate' | 'ownerId'> = [],
  ) =>
    request<MerchantVerificationResponse>(
      `/v1/admin/verifications/${verificationId}/reject`,
      { method: 'POST', body: JSON.stringify({ reason, flaggedDocuments }) },
      token,
    ),

  listAdminProperties: (token: string, status: 'pending' | 'live' | 'changes_requested' = 'pending') =>
    request<MerchantPropertySummary[]>(`/v1/admin/properties?status=${status}`, {}, token),

  getAdminProperty: (propertyId: string, token: string) =>
    request<MerchantPropertyDetail>(`/v1/admin/properties/${propertyId}`, {}, token),

  approveProperty: (propertyId: string, token: string, note?: string) =>
    request<MerchantPropertyDetail>(
      `/v1/admin/properties/${propertyId}/approve`,
      { method: 'POST', body: JSON.stringify(note?.trim() ? { note: note.trim() } : {}) },
      token,
    ),

  rejectProperty: (propertyId: string, reason: string, token: string) =>
    request<MerchantPropertyDetail>(
      `/v1/admin/properties/${propertyId}/reject`,
      { method: 'POST', body: JSON.stringify({ reason }) },
      token,
    ),
};

/** "Remember me" keeps the session in localStorage; otherwise it lives in this tab only (sessionStorage). */
function tokenStore(): Storage {
  return sessionStorage.getItem('accessToken') ? sessionStorage : localStorage;
}

export function storeSession(tokens: TokenResponse, remember: boolean) {
  if (typeof window === 'undefined' || !tokens.accessToken) return;
  clearToken();
  const store = remember ? localStorage : sessionStorage;
  store.setItem('accessToken', tokens.accessToken);
  if (tokens.refreshToken) store.setItem('refreshToken', tokens.refreshToken);
}

export function saveToken(token: string) {
  if (typeof window !== 'undefined') tokenStore().setItem('accessToken', token);
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return sessionStorage.getItem('accessToken') ?? localStorage.getItem('accessToken');
}

export function clearToken() {
  if (typeof window === 'undefined') return;
  for (const store of [localStorage, sessionStorage]) {
    store.removeItem('accessToken');
    store.removeItem('refreshToken');
  }
}

export function defaultCheckInDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

export function defaultCheckOutDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 2);
  return d.toISOString().slice(0, 10);
}

export function toStayIso(checkInDate: string, checkOutDate: string) {
  return {
    checkIn: new Date(`${checkInDate}T14:00:00.000Z`).toISOString(),
    checkOut: new Date(`${checkOutDate}T11:00:00.000Z`).toISOString(),
  };
}
