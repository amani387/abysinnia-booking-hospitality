import type {
  AdminVerificationRow,
  BookingDetail,
  BookingResponse,
  BookingSummary,
  CancellationResponse,
  FloorPlanUpsertRequest,
  LockResponse,
  MeResponse,
  MerchantApplyRequest,
  MerchantBookingRow,
  MerchantDashboard,
  MerchantPropertyDetail,
  MerchantPropertyInput,
  MerchantPropertySummary,
  MerchantVerificationResponse,
  PaymentInitiateResponse,
  PropertyDetail,
  PropertySummary,
  TokenResponse,
  UserResponse,
} from '@ethiopia-booking/api-types';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_URL}${path}`, { ...options, headers });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(res.status, body.message ?? res.statusText);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  login: (email: string, password: string) =>
    request<TokenResponse>('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  register: (body: {
    email: string;
    password: string;
    fullName: string;
    role: 'guest' | 'merchant';
    phone?: string;
  }) =>
    request<UserResponse>('/v1/auth/register', { method: 'POST', body: JSON.stringify(body) }),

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

  listMerchantProperties: (token: string, filter?: 'all' | 'live' | 'draft' | 'pending') => {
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

  listAdminVerifications: (token: string, status: 'pending' | 'approved' | 'rejected' = 'pending') =>
    request<AdminVerificationRow[]>(`/v1/admin/verifications?status=${status}`, {}, token),

  approveVerification: (verificationId: string, token: string) =>
    request<MerchantVerificationResponse>(`/v1/admin/verifications/${verificationId}/approve`, {
      method: 'POST',
    }, token),

  rejectVerification: (verificationId: string, token: string, reason?: string) =>
    request<MerchantVerificationResponse>(`/v1/admin/verifications/${verificationId}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }, token),

  listPendingProperties: (token: string) =>
    request<MerchantPropertySummary[]>('/v1/admin/properties', {}, token),

  approveProperty: (propertyId: string, token: string) =>
    request<MerchantPropertyDetail>(`/v1/admin/properties/${propertyId}/approve`, {
      method: 'POST',
    }, token),
};

export function saveToken(token: string) {
  if (typeof window !== 'undefined') localStorage.setItem('accessToken', token);
}

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('accessToken');
}

export function clearToken() {
  if (typeof window !== 'undefined') localStorage.removeItem('accessToken');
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
